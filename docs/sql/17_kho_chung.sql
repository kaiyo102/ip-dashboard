-- =====================================================================
-- 17_kho_chung.sql – Kho chung vật tư của công ty
-- =====================================================================
-- Nghiệp vụ:
--   * Mỗi công trình có kho riêng (tồn kho theo project_materials như hiện nay).
--   * Công ty có MỘT kho chung. Công trình thiếu vật tư -> lấy từ kho chung;
--     công trình dư -> trả về kho chung.
--   * Vật tư không cố định theo công trình: khi chuyển, nếu bên nhận chưa có
--     vật tư đó trong danh sách thì tự thêm (định mức 0).
--
-- Cách làm (chỉ THÊM, không sửa bảng / trigger / RLS / view đang có của migration 01 → 16):
--   * Kho chung được lưu như một "công trình kho" (projects) và được đánh dấu trong
--     bảng mới material_stores. Nhờ vậy tồn kho, phiếu nhập / xuất, chuyển kho
--     (transfer_material), kiểm kê, báo cáo NXT, giá bình quân, chặn tồn âm, RLS...
--     dùng lại nguyên vẹn cho kho chung.
--   * RPC move_material_store(): lấy từ / trả về kho chung trong MỘT giao dịch,
--     tự thêm vật tư vào kho bên nhận nếu chưa có, rồi gọi transfer_material().
--   * Trigger chặn lưu trữ / hoàn thành / huỷ "công trình kho".
--
-- Phân quyền: kho chung là một công trình nên ai được xem / ghi kho chung do
-- cơ chế sẵn có quyết định: quyền module Vật tư phạm vi "toàn công ty", hoặc
-- phân công nhân sự (thủ kho, chỉ huy trưởng...) vào công trình "Kho chung".
--
-- Chạy: Supabase Dashboard › SQL Editor (quyền postgres), chạy cả file một lần.
-- Chạy lại nhiều lần không sao (if not exists / or replace / kiểm tra trước khi thêm).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Bảng kho vật tư
-- ---------------------------------------------------------------------
create table if not exists public.material_stores (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null unique references public.projects(id) on delete restrict,
  kind        text not null default 'central' check (kind in ('central')),
  name        text not null check (char_length(name) between 2 and 120),
  note        text,
  created_at  timestamptz not null default now()
);

comment on table public.material_stores is 'Kho vật tư dùng chung của công ty. Mỗi kho gắn với một "công trình kho" (projects) để dùng lại tồn kho, phiếu kho, chuyển kho.';
comment on column public.material_stores.project_id is 'Công trình kho (projects.id) giữ tồn kho của kho này';
comment on column public.material_stores.kind is 'central = Kho chung công ty (chỉ có 1)';

-- Chỉ một kho chung
create unique index if not exists material_stores_one_central
  on public.material_stores (kind) where kind = 'central';

alter table public.material_stores enable row level security;

-- Ai đăng nhập cũng biết kho chung là công trình nào (không phải dữ liệu nhạy cảm).
-- Tồn kho của kho chung vẫn do RLS của project_materials / v_material_stock quyết định.
drop policy if exists material_stores_select on public.material_stores;
create policy material_stores_select on public.material_stores
  for select to authenticated using (true);
-- Không có policy thêm / sửa / xoá: chỉ quản trị CSDL đổi qua SQL.

revoke all on public.material_stores from anon;
grant select on public.material_stores to authenticated;

-- ---------------------------------------------------------------------
-- 2. Tạo kho chung (công trình kho + bản ghi kho) nếu chưa có
-- ---------------------------------------------------------------------
do $$
declare
  v_project uuid;
begin
  if exists (select 1 from public.material_stores where kind = 'central') then
    return;
  end if;

  select id into v_project from public.projects where code = 'KHO-CHUNG';
  if v_project is null then
    insert into public.projects (code, name, project_type, progress_mode, status, contract_status, note)
    values ('KHO-CHUNG', 'Kho chung công ty', 'construction', 'by_time', 'in_progress', 'signed',
            'Công trình kho: giữ tồn kho vật tư dùng chung. Không dùng cho thi công.')
    returning id into v_project;
  end if;

  insert into public.material_stores (project_id, kind, name)
  values (v_project, 'central', 'Kho chung công ty');
end $$;

-- ---------------------------------------------------------------------
-- 3. Không cho lưu trữ / hoàn thành / huỷ công trình kho
-- ---------------------------------------------------------------------
create or replace function public.guard_store_project()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.material_stores s where s.project_id = old.id) then
    if new.deleted_at is not null and old.deleted_at is null then
      raise exception 'Không thể lưu trữ "%": đây là công trình giữ tồn kho chung.', old.name using errcode = 'P0001';
    end if;
    if new.status in ('completed', 'cancelled') and old.status is distinct from new.status then
      raise exception 'Không thể chuyển "%" sang hoàn thành / huỷ: đây là công trình giữ tồn kho chung.', old.name using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_store_project on public.projects;
create trigger guard_store_project
  before update on public.projects
  for each row execute function public.guard_store_project();

-- ---------------------------------------------------------------------
-- 4. Lấy từ / trả về kho chung
-- ---------------------------------------------------------------------
-- p_direction: 'from_store' = công trình thiếu, lấy từ kho chung
--              'to_store'   = công trình dư, trả về kho chung
-- SECURITY INVOKER: mọi kiểm tra quyền (RLS, transfer_material) chạy với quyền người gọi.
create or replace function public.move_material_store(
  p_project   uuid,
  p_material  uuid,
  p_direction text,
  p_quantity  numeric,
  p_date      date default current_date,
  p_note      text default null
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_store     uuid;
  v_store_pm  uuid;
  v_site_pm   uuid;
begin
  if p_direction not in ('from_store', 'to_store') then
    raise exception 'Hướng chuyển không hợp lệ (from_store / to_store).' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Số lượng chuyển phải lớn hơn 0.' using errcode = '22023';
  end if;

  select project_id into v_store from public.material_stores where kind = 'central';
  if v_store is null then
    raise exception 'Chưa có kho chung. Liên hệ quản trị viên.' using errcode = 'P0001';
  end if;
  if p_project = v_store then
    raise exception 'Hãy chọn công trình cần lấy / trả vật tư (không phải kho chung).' using errcode = 'P0001';
  end if;

  -- Vật tư không cố định: bên nào chưa có vật tư này thì tự thêm (định mức 0)
  select id into v_store_pm from public.project_materials where project_id = v_store and material_id = p_material;
  if v_store_pm is null then
    insert into public.project_materials (project_id, material_id) values (v_store, p_material)
    returning id into v_store_pm;
  end if;

  select id into v_site_pm from public.project_materials where project_id = p_project and material_id = p_material;
  if v_site_pm is null then
    insert into public.project_materials (project_id, material_id) values (p_project, p_material)
    returning id into v_site_pm;
  end if;

  -- Ghi chứng từ chuyển + phiếu xuất / nhập (giá bình quân, chặn tồn âm do transfer_material lo)
  if p_direction = 'from_store' then
    perform public.transfer_material(
      p_from_project_material => v_store_pm,
      p_to_project_material   => v_site_pm,
      p_quantity              => p_quantity,
      p_transfer_date         => p_date,
      p_note                  => coalesce(p_note, 'Lấy từ kho chung'));
  else
    perform public.transfer_material(
      p_from_project_material => v_site_pm,
      p_to_project_material   => v_store_pm,
      p_quantity              => p_quantity,
      p_transfer_date         => p_date,
      p_note                  => coalesce(p_note, 'Trả về kho chung'));
  end if;
end $$;

comment on function public.move_material_store(uuid, uuid, text, numeric, date, text)
  is 'Lấy vật tư từ kho chung về công trình (from_store) hoặc trả vật tư dư về kho chung (to_store); tự thêm vật tư vào kho bên nhận nếu chưa có.';

revoke all on function public.move_material_store(uuid, uuid, text, numeric, date, text) from public, anon;
grant execute on function public.move_material_store(uuid, uuid, text, numeric, date, text) to authenticated;

commit;

-- Báo PostgREST nạp lại cấu trúc để app thấy bảng / hàm mới ngay
notify pgrst, 'reload schema';
