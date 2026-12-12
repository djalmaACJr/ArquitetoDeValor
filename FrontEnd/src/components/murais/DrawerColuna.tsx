import { useState } from 'react'
import { Drawer, Field, Input, ColorPicker, BtnSalvar, BtnCancelar } from '../ui/shared'
import type { MuralColuna } from '../../types'

interface FormState {
  nome: string
  cor:  string
  temCor: boolean
}

const COR_PADRAO = '#4da6ff'
const VAZIO: FormState = { nome: '', cor: COR_PADRAO, temCor: false }

function de(c: MuralColuna): FormState {
  return { nome: c.nome, cor: c.cor ?? COR_PADRAO, temCor: !!c.cor }
}

export function DrawerColuna({
  open,
  coluna,
  onClose,
  onSalvar,
}: {
  open:     boolean
  coluna:   MuralColuna | null
  onClose:  () => void
  onSalvar: (payload: { nome: string; cor: string | null }, id?: string) => Promise<{ ok: boolean; erro: string | null }>
}) {
  const [form,     setForm]     = useState<FormState>(VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erro,     setErro]     = useState<string | null>(null)

  const [prevOpen, setPrevOpen] = useState(open)
  const [prevColuna, setPrevColuna] = useState(coluna)
  if (open !== prevOpen || coluna !== prevColuna) {
    setPrevOpen(open)
    setPrevColuna(coluna)
    if (open) { setForm(coluna ? de(coluna) : VAZIO); setErro(null) }
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm(f => ({ ...f, [k]: v }))

  async function salvar() {
    setErro(null)
    if (!form.nome.trim()) return setErro('Nome é obrigatório')

    setSalvando(true)
    const res = await onSalvar(
      { nome: form.nome.trim(), cor: form.temCor ? form.cor : null },
      coluna?.id,
    )
    setSalvando(false)
    if (res.ok) onClose()
    else setErro(res.erro ?? 'Erro ao salvar')
  }

  const editando = !!coluna
  const titulo   = editando ? 'Editar coluna' : 'Nova coluna'

  return (
    <Drawer open={open} onClose={onClose} titulo={titulo}
      rodape={<><BtnSalvar editando={editando} onClick={salvar} salvando={salvando}/><BtnCancelar onClick={onClose}/></>}>

      <Field label="Nome">
        <Input value={form.nome} onChange={e => set('nome', e.target.value)} maxLength={60}
          placeholder="Ex.: A fazer, Em andamento, Feito" />
      </Field>

      <Field label="Cor de acento (opcional)">
        <label className="flex items-center gap-2 mb-2 text-[15px]" style={{ color: '#8b92a8' }}>
          <input type="checkbox" checked={form.temCor} onChange={e => set('temCor', e.target.checked)} />
          Destacar o cabeçalho da coluna com uma cor
        </label>
        {form.temCor && <ColorPicker value={form.cor} onChange={v => set('cor', v)} />}
      </Field>

      {erro && <p className="text-[13px] text-red-400 text-center">{erro}</p>}
    </Drawer>
  )
}
