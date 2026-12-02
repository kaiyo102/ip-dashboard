// Chi tiết một đợt khảo sát cải tạo: mặt bằng + phòng, cửa / lỗ mở, tường phá / xây,
// hạng mục cải tạo (khối lượng, dự toán sơ bộ), ảnh hiện trạng.
import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  DoorOpen,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react'
import FloorPlan from './FloorPlan'
import { GenerateItemsDialog, ItemDialog, OpeningDialog, PhotoDialog, RoomDialog, WallDialog } from './SurveyDialogs'
import { Badge, ConfirmDialog, ErrorBanner, Modal, TableState, Tabs } from '../ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { archiveAttachment, deleteSurveyChild, fetchSurveyDetail, signFileUrls } from '../../services/site'
import { employeeLabel, projectLabel } from '../../utils/labels'
import {
  ANCHOR_SIDE,
  OPENING_ACTION,
  OPENING_ACTION_TONE,
  OPENING_KIND,
  SIDE,
  SURVEY_ITEM_SOURCE,
  WALL_KIND,
  WALL_KIND_TONE,
} from '../../utils/siteLabels'
import { roomAreas, wallSegment } from '../../utils/surveyGeometry'
import { csvNumber, downloadCsv, fmtDate, fmtMoney, fmtQty, num } from '../../utils/format'

const EMPTY = { rooms: [], openings: [], walls: [], photos: [], items: [] }
const CHILD_LABEL = { rooms: 'phòng', openings: 'cửa / lỗ mở', walls: 'tường', items: 'hạng mục', photos: 'ảnh' }

export default function SurveyDetail({ survey, project, lookups, perm, categories, onBack, onEdit, onDelete, showToast }) {
  const [tab, setTab] = useState('plan')
  const [floor, setFloor] = useState(1)
  const [selectedRoomId, setSelectedRoomId] = useState(null)
  const [dialog, setDialog] = useState(null) // { kind, row }
  const [lightbox, setLightbox] = useState(null)

  const detail = useAsync(() => fetchSurveyDetail(survey.id), [survey.id])
  const data = detail.data || EMPTY
  const roomById = useMemo(() => new Map(data.rooms.map((r) => [r.id, r])), [data.rooms])
  const categoryByCode = useMemo(() => new Map((categories.data || []).map((c) => [c.code, c])), [categories.data])

  // Link xem ảnh (bucket không công khai -> link ký có hạn)
  const photoPaths = data.photos.map((p) => p.attachments?.object_path).filter(Boolean)
  const urls = useAsync(() => signFileUrls(photoPaths), [photoPaths.join('|')])

  const floors = Array.from({ length: Math.max(num(survey.floor_count), 1) }, (_, i) => i + 1)
  const onFloor = (row) => row.floor_no === floor
  const floorRooms = data.rooms.filter(onFloor)
  const floorRoomIds = new Set(floorRooms.map((r) => r.id))
  const floorOpenings = data.openings.filter((o) => floorRoomIds.has(o.room_id))
  const floorWalls = data.walls.filter(onFloor)
  const floorPhotos = data.photos.filter(onFloor)

  const itemsTotal = data.items.reduce((s, i) => s + num(i.amount ?? num(i.quantity) * num(i.unit_price)), 0)
  const surveyor = employeeLabel(lookups.employeeById.get(survey.surveyor_employee_id))

  const canAdd = perm.can('insert')
  const canEdit = perm.can('update')
  const canDelete = perm.can('delete')

  function saved(message) {
    setDialog(null)
    detail.reload()
    showToast(message)
  }

  async function removeChild(kind, row) {
    try {
      await deleteSurveyChild(kind, row.id)
      if (kind === 'photos' && row.attachment_id) await archiveAttachment(row.attachment_id).catch(() => {})
      if (kind === 'rooms' && row.id === selectedRoomId) setSelectedRoomId(null)
      saved(`Đã xoá ${CHILD_LABEL[kind]}.`)
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  function exportItems() {
    downloadCsv(
      `khao-sat_${project?.code || ''}_${survey.survey_date}`,
      ['Nhóm', 'Hạng mục', 'Tầng', 'Phòng', 'Khối lượng', 'Đơn vị', 'Đơn giá', 'Thành tiền', 'Nguồn'],
      data.items.map((i) => [
        categoryByCode.get(i.category_code)?.name || i.category_code,
        i.description,
        i.floor_no,
        roomById.get(i.room_id)?.name || '',
        csvNumber(i.quantity),
        i.unit,
        csvNumber(i.unit_price),
        csvNumber(Math.round(num(i.amount))),
        SURVEY_ITEM_SOURCE[i.source] || i.source,
      ]),
    )
  }

  // Thao tác sửa / xoá trên một dòng
  const rowActions = (kind, row, editKind, locked = false) => (
    <td className="ui-actions">
      {canEdit && editKind && !locked && (
        <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setDialog({ kind: editKind, row })}>
          <Pencil size={15} />
        </button>
      )}
      {canDelete && !locked && (
        <button type="button" className="ui-icon-btn danger" title="Xoá" onClick={() => setDialog({ kind: 'delete', childKind: kind, row })}>
          <Trash2 size={15} />
        </button>
      )}
    </td>
  )

  const floorPicker = (
    <div className="ui-segment">
      {floors.map((n) => (
        <button key={n} type="button" className={floor === n ? 'active' : ''} onClick={() => setFloor(n)}>
          Tầng {n}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <section className="panel">
        <div className="site-detail-head">
          <div>
            <button type="button" className="ui-btn ghost sm" onClick={onBack}>
              <ArrowLeft size={14} /> Danh sách đợt khảo sát
            </button>
            <h2 style={{ marginTop: 10 }}>{survey.name}</h2>
            <p>
              {projectLabel(project)} · Ngày {fmtDate(survey.survey_date)} · {survey.floor_count} tầng
              {surveyor ? ` · Người khảo sát: ${surveyor}` : ''}
            </p>
            {survey.note && <p>Yêu cầu của khách: {survey.note}</p>}
          </div>
          <div className="site-detail-actions">
            <button type="button" className="ui-btn ghost sm" onClick={detail.reload}>
              <RefreshCw size={14} /> Tải lại
            </button>
            {canEdit && (
              <button type="button" className="ui-btn ghost sm" onClick={onEdit}>
                <Pencil size={14} /> Sửa đợt
              </button>
            )}
            {canDelete && (
              <button type="button" className="ui-btn ghost sm" onClick={onDelete}>
                <Trash2 size={14} /> Xoá đợt
              </button>
            )}
          </div>
        </div>
        <div className="ui-summary">
          <span>
            <b>{data.rooms.length}</b> phòng
          </span>
          <span>
            Diện tích sàn <b>{fmtQty(data.rooms.reduce((s, r) => s + num(r.width_m) * num(r.depth_m), 0))} m²</b>
          </span>
          <span>
            <b>{data.items.length}</b> hạng mục · dự toán sơ bộ <b>{fmtMoney(itemsTotal)} đ</b>
          </span>
          <span>
            <b>{data.photos.length}</b> ảnh
          </span>
        </div>
      </section>

      <ErrorBanner message={detail.error} onRetry={detail.reload} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'plan', label: 'Mặt bằng & phòng', icon: LayoutGrid, count: data.rooms.length },
          { value: 'openings', label: 'Cửa / lỗ mở', icon: DoorOpen, count: data.openings.length },
          { value: 'walls', label: 'Tường phá / xây', icon: Square, count: data.walls.length },
          { value: 'items', label: 'Hạng mục cải tạo', icon: ListChecks, count: data.items.length },
          { value: 'photos', label: 'Ảnh hiện trạng', icon: ImageIcon, count: data.photos.length },
        ]}
      />

      {/* ---------- Mặt bằng & phòng ---------- */}
      {tab === 'plan' && (
        <section className="panel">
          <div className="ui-toolbar">
            {floorPicker}
            <div className="ui-toolbar-right">
              {canAdd && (
                <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'room' })}>
                  <Plus size={15} /> Thêm phòng
                </button>
              )}
            </div>
          </div>
          {floorRooms.length > 0 || floorWalls.length > 0 ? (
            <FloorPlan
              rooms={floorRooms}
              openings={floorOpenings}
              walls={floorWalls}
              photos={floorPhotos}
              roomById={roomById}
              selectedRoomId={selectedRoomId}
              onSelectRoom={(id) => setSelectedRoomId((cur) => (cur === id ? null : id))}
            />
          ) : (
            <div className="ui-empty">{detail.loading ? 'Đang tải...' : `Tầng ${floor} chưa có phòng. Bấm "Thêm phòng" để dựng mặt bằng.`}</div>
          )}
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Phòng</th>
                  <th className="num">Rộng × sâu (m)</th>
                  <th className="num">Cao (m)</th>
                  <th className="num">Sàn (m²)</th>
                  <th className="num">Tường trừ cửa (m²)</th>
                  <th>Vị trí</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {floorRooms.map((r) => {
                  const a = roomAreas(r, data.openings.filter((o) => o.room_id === r.id))
                  const anchor = roomById.get(r.anchor_room_id)
                  return (
                    <tr key={r.id} className={`clickable ${r.id === selectedRoomId ? 'is-selected' : ''}`} onClick={() => setSelectedRoomId(r.id)}>
                      <td className="strong">{r.name}</td>
                      <td className="num nowrap">
                        {fmtQty(r.width_m)} × {fmtQty(r.depth_m)}
                      </td>
                      <td className="num">{r.height_m ? fmtQty(r.height_m) : <span className="muted">—</span>}</td>
                      <td className="num">{fmtQty(a.floor)}</td>
                      <td className="num" title={a.assumedHeight ? 'Giả định cao 3 m' : undefined}>
                        {fmtQty(a.wall)}
                        {a.assumedHeight && <sup className="muted"> *</sup>}
                      </td>
                      <td className="ui-cell-text">
                        {anchor
                          ? `${ANCHOR_SIDE[r.anchor_side]} ${anchor.name}${num(r.anchor_shift_m) ? `, lệch ${fmtQty(r.anchor_shift_m)} m` : ''}`
                          : `X ${fmtQty(r.pos_x)} · Y ${fmtQty(r.pos_y)}`}
                      </td>
                      {rowActions('rooms', r, 'room')}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="ui-footnote">Bấm vào phòng trên bản vẽ hoặc trong bảng để đánh dấu. (*) phòng chưa nhập chiều cao: tính với 3 m.</p>
        </section>
      )}

      {/* ---------- Cửa / lỗ mở ---------- */}
      {tab === 'openings' && (
        <section className="panel">
          <div className="ui-toolbar">
            <span className="ui-toolbar-hint muted">Cửa đi, cửa sổ, cửa cuốn, lỗ mở trên tường của từng phòng.</span>
            <div className="ui-toolbar-right">
              {canAdd && (
                <button type="button" className="ui-btn primary" disabled={!data.rooms.length} onClick={() => setDialog({ kind: 'opening' })}>
                  <Plus size={15} /> Thêm cửa
                </button>
              )}
            </div>
          </div>
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Phòng</th>
                  <th>Cạnh</th>
                  <th>Loại</th>
                  <th className="num">Rộng × cao (m)</th>
                  <th className="num">Cách góc (m)</th>
                  <th>Xử lý</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={7} loading={detail.loading && !detail.data} empty={!detail.loading && data.openings.length === 0}>
                  {data.rooms.length ? 'Chưa có cửa nào.' : 'Thêm phòng trước rồi mới thêm cửa.'}
                </TableState>
                {[...data.openings]
                  .sort((a, b) => (roomById.get(a.room_id)?.floor_no || 0) - (roomById.get(b.room_id)?.floor_no || 0))
                  .map((o) => {
                    const room = roomById.get(o.room_id)
                    return (
                      <tr key={o.id}>
                        <td>
                          <strong>{room?.name || '—'}</strong>
                          <span className="sub">Tầng {room?.floor_no}</span>
                        </td>
                        <td>{SIDE[o.side]}</td>
                        <td>{OPENING_KIND[o.kind]}</td>
                        <td className="num nowrap">
                          {fmtQty(o.width_m)} × {o.height_m ? fmtQty(o.height_m) : '—'}
                        </td>
                        <td className="num">{fmtQty(o.offset_m)}</td>
                        <td>
                          <Badge tone={OPENING_ACTION_TONE[o.action]}>{OPENING_ACTION[o.action]}</Badge>
                        </td>
                        {rowActions('openings', o, 'opening')}
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---------- Tường phá / xây ---------- */}
      {tab === 'walls' && (
        <section className="panel">
          <div className="ui-toolbar">
            <span className="ui-toolbar-hint muted">Tường cần phá dỡ hoặc xây mới; khối lượng tự tính khi "Tạo hạng mục tự động".</span>
            <div className="ui-toolbar-right">
              {canAdd && (
                <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'wall' })}>
                  <Plus size={15} /> Thêm tường
                </button>
              )}
            </div>
          </div>
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Tầng</th>
                  <th>Loại</th>
                  <th>Vị trí</th>
                  <th className="num">Dài (m)</th>
                  <th className="num">Dày (m)</th>
                  <th className="num">Cao (m)</th>
                  <th>Ghi chú</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={8} loading={detail.loading && !detail.data} empty={!detail.loading && data.walls.length === 0}>
                  Chưa có tường phá dỡ / xây mới.
                </TableState>
                {data.walls.map((w) => {
                  const seg = wallSegment(w, roomById)
                  const room = roomById.get(w.room_id)
                  return (
                    <tr key={w.id}>
                      <td>Tầng {w.floor_no}</td>
                      <td>
                        <Badge tone={WALL_KIND_TONE[w.kind]}>{WALL_KIND[w.kind]}</Badge>
                      </td>
                      <td className="ui-cell-text">
                        {room
                          ? `${room.name}, cạnh ${SIDE[w.side]?.toLowerCase()}${num(w.from_m) || w.to_m !== null ? ` (${fmtQty(w.from_m)}–${w.to_m === null ? 'hết' : fmtQty(w.to_m)} m)` : ''}`
                          : `(${fmtQty(w.x1)}; ${fmtQty(w.y1)}) → (${fmtQty(w.x2)}; ${fmtQty(w.y2)})`}
                      </td>
                      <td className="num">{seg ? fmtQty(Math.round(seg.length * 100) / 100) : '—'}</td>
                      <td className="num">{fmtQty(w.thickness_m)}</td>
                      <td className="num">{w.height_m ? fmtQty(w.height_m) : <span className="muted">cao trần</span>}</td>
                      <td className="ui-cell-text" title={w.note || ''}>
                        {w.note || ''}
                      </td>
                      {rowActions('walls', w, 'wall')}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---------- Hạng mục cải tạo ---------- */}
      {tab === 'items' && (
        <section className="panel">
          <div className="ui-toolbar">
            <span className="ui-toolbar-hint muted">Khối lượng và dự toán sơ bộ của đợt khảo sát.</span>
            <div className="ui-toolbar-right">
              {perm.can('export') && (
                <button type="button" className="ui-btn ghost" onClick={exportItems} disabled={!data.items.length}>
                  <Download size={15} /> CSV
                </button>
              )}
              {canAdd && (
                <>
                  <button type="button" className="ui-btn ghost" onClick={() => setDialog({ kind: 'generate' })}>
                    <Sparkles size={15} /> Tạo tự động
                  </button>
                  <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'item' })}>
                    <Plus size={15} /> Thêm hạng mục
                  </button>
                </>
              )}
            </div>
          </div>
          <ErrorBanner message={categories.error} onRetry={categories.reload} />
          <div className="table-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Hạng mục</th>
                  <th>Nhóm</th>
                  <th>Tầng / phòng</th>
                  <th className="num">Khối lượng</th>
                  <th className="num">Đơn giá</th>
                  <th className="num">Thành tiền</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                <TableState colSpan={7} loading={detail.loading && !detail.data} empty={!detail.loading && data.items.length === 0}>
                  Chưa có hạng mục. Dùng "Tạo tự động" để tính khối lượng từ phòng, tường, cửa.
                </TableState>
                {data.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.description}</strong>
                      <span className="sub">
                        {SURVEY_ITEM_SOURCE[i.source] || i.source}
                        {i.pushed_to_bid_at && ' · đã đưa vào dự toán'}
                      </span>
                    </td>
                    <td>{categoryByCode.get(i.category_code)?.name || i.category_code}</td>
                    <td className="nowrap">
                      Tầng {i.floor_no}
                      {i.room_id && <span className="sub">{roomById.get(i.room_id)?.name}</span>}
                    </td>
                    <td className="num nowrap">
                      {fmtQty(i.quantity)} <span className="muted">{i.unit}</span>
                    </td>
                    <td className="num">{fmtMoney(i.unit_price)}</td>
                    <td className="num strong">{fmtMoney(i.amount ?? num(i.quantity) * num(i.unit_price))}</td>
                    {rowActions('items', i, 'item', Boolean(i.pushed_to_bid_at))}
                  </tr>
                ))}
              </tbody>
              {data.items.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={5}>Tổng dự toán sơ bộ ({data.items.length} hạng mục)</td>
                    <td className="num strong">{fmtMoney(itemsTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <p className="ui-footnote">Hạng mục đã đưa sang dự toán trúng thầu thì không sửa / xoá ở đây.</p>
        </section>
      )}

      {/* ---------- Ảnh hiện trạng ---------- */}
      {tab === 'photos' && (
        <section className="panel">
          <div className="ui-toolbar">
            {floorPicker}
            <div className="ui-toolbar-right">
              {canAdd && (
                <button type="button" className="ui-btn primary" onClick={() => setDialog({ kind: 'photo' })}>
                  <Camera size={15} /> Thêm ảnh
                </button>
              )}
            </div>
          </div>
          <ErrorBanner message={urls.error} onRetry={urls.reload} />
          {floorPhotos.length === 0 ? (
            <div className="ui-empty">Tầng {floor} chưa có ảnh hiện trạng.</div>
          ) : (
            <div className="site-photo-grid">
              {floorPhotos.map((p) => {
                const url = urls.data?.[p.attachments?.object_path]
                return (
                  <div key={p.id} className="site-photo">
                    <button type="button" className="site-photo-thumb" onClick={() => url && setLightbox({ url, photo: p })} title="Xem ảnh lớn">
                      {url ? <img src={url} alt={p.note || p.attachments?.original_name || 'Ảnh hiện trạng'} loading="lazy" /> : <ImageIcon size={28} color="#9aa3ad" />}
                    </button>
                    <div className="site-photo-body">
                      <strong>{roomById.get(p.room_id)?.name || `Tầng ${p.floor_no}`}</strong>
                      {p.note && <span>{p.note}</span>}
                      <span className="muted">{fmtDate(p.created_at)}</span>
                    </div>
                    {canDelete && (
                      <div className="site-photo-actions">
                        <button type="button" className="ui-icon-btn danger" title="Xoá ảnh" onClick={() => setDialog({ kind: 'delete', childKind: 'photos', row: p })}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* ---------- Hộp thoại ---------- */}
      {dialog?.kind === 'room' && (
        <RoomDialog
          survey={survey}
          room={dialog.row}
          rooms={data.rooms}
          floor={floor}
          onClose={() => setDialog(null)}
          onSaved={() => saved(dialog.row ? 'Đã lưu phòng.' : 'Đã thêm phòng.')}
        />
      )}
      {dialog?.kind === 'opening' && (
        <OpeningDialog
          survey={survey}
          opening={dialog.row}
          rooms={data.rooms}
          roomId={selectedRoomId}
          onClose={() => setDialog(null)}
          onSaved={() => saved(dialog.row ? 'Đã lưu cửa.' : 'Đã thêm cửa.')}
        />
      )}
      {dialog?.kind === 'wall' && (
        <WallDialog
          survey={survey}
          wall={dialog.row}
          rooms={data.rooms}
          floor={floor}
          onClose={() => setDialog(null)}
          onSaved={() => saved(dialog.row ? 'Đã lưu tường.' : 'Đã thêm tường.')}
        />
      )}
      {dialog?.kind === 'item' && (
        <ItemDialog
          survey={survey}
          item={dialog.row}
          rooms={data.rooms}
          categories={categories.data || []}
          floor={floor}
          onClose={() => setDialog(null)}
          onSaved={() => saved(dialog.row ? 'Đã lưu hạng mục.' : 'Đã thêm hạng mục.')}
        />
      )}
      {dialog?.kind === 'generate' && (
        <GenerateItemsDialog
          survey={survey}
          rooms={data.rooms}
          openings={data.openings}
          walls={data.walls}
          categories={categories.data || []}
          existing={data.items}
          onClose={() => setDialog(null)}
          onSaved={(rows) => saved(`Đã thêm ${rows?.length || 0} hạng mục.`)}
        />
      )}
      {dialog?.kind === 'photo' && (
        <PhotoDialog
          survey={survey}
          moduleCode={perm.code}
          rooms={data.rooms}
          floor={floor}
          onClose={() => setDialog(null)}
          onSaved={(count) => saved(`Đã tải lên ${count} ảnh.`)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Xoá ${CHILD_LABEL[dialog.childKind]}`}
          message={
            dialog.childKind === 'rooms'
              ? `Xoá phòng "${dialog.row.name}"? Các cửa của phòng này cũng bị xoá theo.`
              : `Xoá ${CHILD_LABEL[dialog.childKind]} này? Không khôi phục được.`
          }
          confirmLabel="Xoá"
          danger
          onClose={() => setDialog(null)}
          onConfirm={() => removeChild(dialog.childKind, dialog.row)}
        />
      )}
      {lightbox && (
        <Modal
          title={roomById.get(lightbox.photo.room_id)?.name || `Tầng ${lightbox.photo.floor_no}`}
          subtitle={lightbox.photo.note || lightbox.photo.attachments?.original_name}
          onClose={() => setLightbox(null)}
          wide
        >
          <img className="site-lightbox" src={lightbox.url} alt={lightbox.photo.note || 'Ảnh hiện trạng'} />
        </Modal>
      )}
    </>
  )
}
