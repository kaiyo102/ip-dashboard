// Tab "Danh mục vật tư" (material_catalog): danh mục dùng chung mọi công trình.
// Không xoá: ngừng dùng bằng is_active = false (chỉ người có quyền sửa toàn công ty).
import { useMemo, useState } from 'react'
import { ArchiveRestore, Archive, Pencil, Plus, Search } from 'lucide-react'
import CatalogDialog from '../../components/warehouse/CatalogDialog'
import { Badge, ErrorBanner, TableState } from '../../components/ui'
import { toMessage } from '../../hooks/errors'
import { updateCatalogItem } from '../../services/warehouse'
import { matches } from '../../utils/format'

export default function CatalogTab({ lookups, perm, catalog, showToast }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [editing, setEditing] = useState(null) // null | 'new' | item

  // Số công trình đang dùng mỗi vật tư
  const usage = useMemo(() => {
    const map = new Map()
    for (const s of lookups.stock) map.set(s.material_id, (map.get(s.material_id) || 0) + 1)
    return map
  }, [lookups.stock])

  const rows = useMemo(
    () =>
      (catalog.data || [])
        .filter((c) => status === 'all' || (status === 'active' ? c.is_active : !c.is_active))
        .filter((c) => matches(`${c.code || ''} ${c.name} ${c.unit} ${c.spec || ''}`, search)),
    [catalog.data, status, search],
  )

  const canAdd = perm.can('insert')
  const canEdit = perm.canAll('update') // RLS: sửa danh mục cần quyền sửa phạm vi toàn công ty

  async function toggleActive(item) {
    try {
      await updateCatalogItem(item.id, { is_active: !item.is_active })
      catalog.reload()
      showToast(item.is_active ? `Đã ngừng dùng "${item.name}".` : `Đã dùng lại "${item.name}".`)
    } catch (err) {
      showToast(toMessage(err), 'error')
    }
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <label className="ui-search">
          <Search size={15} />
          <input type="search" placeholder="Tìm theo tên, mã, quy cách..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="ui-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái">
          <option value="active">Đang dùng</option>
          <option value="inactive">Ngừng dùng</option>
          <option value="all">Tất cả</option>
        </select>
        <div className="ui-toolbar-right">
          {canAdd && (
            <button type="button" className="ui-btn primary" onClick={() => setEditing('new')}>
              <Plus size={15} /> Thêm vật tư
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={catalog.error} onRetry={catalog.reload} />

      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên vật tư</th>
              <th>ĐVT</th>
              <th>Quy cách</th>
              <th className="num">Số công trình dùng</th>
              <th>Trạng thái</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={7} loading={catalog.loading && !catalog.data} empty={!catalog.loading && rows.length === 0}>
              Không có vật tư phù hợp.
            </TableState>
            {rows.map((c) => (
              <tr key={c.id} className={c.is_active ? '' : 'is-void'}>
                <td className="nowrap muted">{c.code || '—'}</td>
                <td className="strong">{c.name}</td>
                <td>{c.unit}</td>
                <td className="ui-cell-text">{c.spec || ''}</td>
                <td className="num">{usage.get(c.id) || 0}</td>
                <td>{c.is_active ? <Badge tone="green">Đang dùng</Badge> : <Badge tone="gray">Ngừng dùng</Badge>}</td>
                <td className="ui-actions">
                  {canEdit && (
                    <>
                      <button type="button" className="ui-icon-btn" title="Sửa" onClick={() => setEditing(c)}>
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="ui-icon-btn"
                        title={c.is_active ? 'Ngừng dùng' : 'Dùng lại'}
                        onClick={() => toggleActive(c)}
                      >
                        {c.is_active ? <Archive size={15} /> : <ArchiveRestore size={15} />}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ui-footnote">
        {rows.length} / {(catalog.data || []).length} vật tư. Vật tư ngừng dùng không xuất hiện khi thêm vào công trình nhưng vẫn giữ lịch sử kho.
      </p>

      {editing && (
        <CatalogDialog
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            catalog.reload()
            lookups.reloadStock() // tên / đơn vị hiển thị trong tồn kho
            showToast('Đã lưu danh mục vật tư.')
          }}
        />
      )}
    </section>
  )
}
