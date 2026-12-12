import { useState } from 'react'
import { Drawer, Field, Input, BtnSalvar, BtnCancelar } from '../ui/shared'
import type { Mural } from '../../types'

interface FormState {
  nome: string
  descricao: string
}

const VAZIO: FormState = { nome: '', descricao: '' }

function de(m: Mural): FormState {
  return { nome: m.nome, descricao: m.descricao ?? '' }
}

export function DrawerMural({
  open,
  mural,
  onClose,
  onSalvar,
}: {
  open:     boolean
  mural:    Mural | null
  onClose:  () => void
  onSalvar: (payload: { nome: string; descricao: string | null }, id?: string) => Promise<{ ok: boolean; erro: string | null }>
}) {
  const [form,     setForm]     = useState<FormState>(VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erro,     setErro]     = useState<string | null>(null)

  const [prevOpen, setPrevOpen] = useState(open)
  const [prevMural, setPrevMural] = useState(mural)
  if (open !== prevOpen || mural !== prevMural) {
    setPrevOpen(open)
    setPrevMural(mural)
    if (open) { setForm(mural ? de(mural) : VAZIO); setErro(null) }
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm(f => ({ ...f, [k]: v }))

  async function salvar() {
    setErro(null)
    if (!form.nome.trim()) return setErro('Nome é obrigatório')

    setSalvando(true)
    const res = await onSalvar(
      { nome: form.nome.trim(), descricao: form.descricao.trim() || null },
      mural?.id,
    )
    setSalvando(false)
    if (res.ok) onClose()
    else setErro(res.erro ?? 'Erro ao salvar')
  }

  const editando = !!mural
  const titulo   = editando ? 'Editar mural' : 'Novo mural'

  return (
    <Drawer open={open} onClose={onClose} titulo={titulo}
      rodape={<><BtnSalvar editando={editando} onClick={salvar} salvando={salvando}/><BtnCancelar onClick={onClose}/></>}>

      <Field label="Nome">
        <Input value={form.nome} onChange={e => set('nome', e.target.value)} maxLength={100}
          placeholder="Ex.: Planejamento 2027" />
      </Field>

      <Field label="Descrição (opcional)">
        <textarea value={form.descricao} onChange={e => set('descricao', e.target.value)} maxLength={500} rows={3}
          placeholder="Ex.: Ideias e tarefas para organizar o próximo ano"
          className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[15px]
            outline-none focus:border-av-green transition-colors resize-none"
          style={{ color: '#e8eaf0' }} />
      </Field>

      {erro && <p className="text-[13px] text-red-400 text-center">{erro}</p>}
    </Drawer>
  )
}
