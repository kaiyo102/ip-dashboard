// Tab "Chuyển kho" (material_transfers): danh sách chứng từ chuyển vật tư giữa công trình,
// tạo chứng từ (RPC transfer_material) và huỷ (RPC void_material_transfer).
import { useMemo, useState } from 'react'
import { ArrowRight, Ban, Plus } from 'lucide-react'
import TransferDialog from '../../components/warehouse/TransferDialog'
import { Badge, ErrorBanner, ProjectSelect, ReasonDialog, TableState } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { toMessage } from '../../hooks/errors'
import { fetchTransfers, voidTransfer } from '../../services/warehouse'
import { fmtDate, fmtMoney, fmtQty, num, startOfYearISO, todayISO } from '../../utils/format'

export default function TransfersTab({ lookups, perm, projectId, setProjectId, showToast }) {
  const [from, setFrom] = useState(startOfYearISO())
  const [to, setTo] = useState(todayISO())
  const [status, setStatus] = useState('posted')
  const [creating, setCreating] = useState(false)
  const [voiding, setVoiding] = useState(null)

  const list = useAsync(() => fetchTransfers({ from, to, status }), [from, to, status])

  const rows = useMemo(
    () =>
      (list.data || [])
        .map((t) => {
          const src = lookups.stockByPm.get(t.from_project_material_id)
          const dst = lookups.stockByPm.get(t.to_project_material_id)
          return {
            ...t,
            materialName: src?.material_name || dst?.material_name || '(không xem được)',
            unit: src?.unit || dst?.unit || '',
            fromProjectId: src?.project_id,
            toProjectId: dst?.project_id,
            fromProject: lookups.projectById.get(src?.project_id),
            toProject: lookups.projectById.get(dst?.project_id),
            value: num(t.quantity) * num(t.unit_price),
          }
        })
        .filter((t) => !projectId || t.fromProjectId === projectId || t.toProjectId === projectId),
    [list.data, lookups.stockByPm, lookups.projectById, projectId],
  )

  function afterChange(message) {
    setCreating(false)
    setVoiding(null)
    list.reload()
    lookups.reloadStock()
    showToast(message)
  }

  async function confirmVoid(reason) {
    try {
      await voidTransfer(voiding.id, reason)
      afterChange('Đã huỷ chứng từ chuyển kho.')
      return null
    } catch (err) {
      return toMessage(err)
    }
  }

  return (
    <section className="panel">
      <div className="ui-toolbar">
        <ProjectSelect projects={lookups.projects} value={projectId} onChange={setProjectId} allLabel="Tất cả công trình" />
        <label className="ui-inline">
          Từ
          <input type="date" className="ui-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="ui-inline">
          đến
          <input type="date" className="ui-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select className="ui-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái">
          <option value="posted">Đã ghi sổ</option>
          <option value="void">Đã huỷ</option>
          <option value="all">Tất cả</option>
        </select>
        <div className="ui-toolbar-right">
          {perm.can('insert') && (
            <button type="button" className="ui-btn primary" onClick={() => setCreating(true)}>
              <Plus size={15} /> Chuyển vật tư
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={list.error} onRetry={list.reload} />

      <div className="table-scroll">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Vật tư</th>
              <th>Từ công trình</th>
              <th aria-label="sang" />
              <th>Đến công trình</th>
              <th className="num">Số lượng</th>
              <th className="num">Đơn giá</th>
              <th className="num">Giá trị</th>
              <th>Ghi chú</th>
              <th>Trạng thái</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            <TableState colSpan={11} loading={list.loading && !list.data} empty={!list.loading && rows.length === 0}>
              Chưa có chứng từ chuyển kho trong khoảng thời gian này.
            </TableState>
            {rows.map((t) => (
              <tr key={t.id} className={t.status === 'void' ? 'is-void' : ''}>
                <td className="nowrap">{fmtDate(t.transfer_date)}</td>
                <td className="strong">{t.materialName}</td>
                <td className="ui-cell-project">{t.fromProject?.name || '—'}</td>
                <td className="muted">
                  <ArrowRight size={14} />
                </td>
                <td className="ui-cell-project">{t.toProject?.name || '—'}</td>
                <td className="num nowrap">
                  {fmtQty(t.quantity)} <span className="muted">{t.unit}</span>
                </td>
                <td className="num">{fmtMoney(t.unit_price)}</td>
                <td className="num strong">{fmtMoney(t.value)}</td>
                <td className="ui-cell-text" title={t.note || ''}>{t.note || ''}</td>
                <td>{t.status === 'void' ? <Badge tone="red">Đã huỷ</Badge> : <Badge tone="green">Đã ghi sổ</Badge>}</td>
                <td className="ui-actions">
                  {t.status === 'posted' && perm.can('delete') && (
                    <button type="button" className="ui-icon-btn danger" title="Huỷ chứng từ" onClick={() => setVoiding(t)}>
                      <Ban size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <TransferDialog
          lookups={lookups}
          initial={projectId ? { fromProjectId: projectId } : null}
          onClose={() => setCreating(false)}
          onSaved={() => afterChange('Đã ghi chứng từ chuyển kho.')}
        />
      )}

      {voiding && (
        <ReasonDialog
          title="Huỷ chứng từ chuyển kho"
          description={`${voiding.materialName}: ${fmtQty(voiding.quantity)} ${voiding.unit} từ ${voiding.fromProject?.name || '?'} sang ${voiding.toProject?.name || '?'}. Huỷ cả phiếu xuất và phiếu nhập; nếu công trình nhận đã dùng hết hàng, CSDL sẽ từ chối vì tồn kho âm.`}
          onConfirm={confirmVoid}
          onClose={() => setVoiding(null)}
        />
      )}
    </section>
  )
}
