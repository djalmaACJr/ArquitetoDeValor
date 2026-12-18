import { useRef, useState } from 'react'
import { Plus, Pencil, Trash2, MapPin, Star } from 'lucide-react'
import { useEnderecosEntrega, type CamposEndereco } from '../../hooks/useCompras'
import type { EnderecoEntrega } from '../../types'
import { buscarCep } from '../../lib/cepRede'
import { campoCompras, estiloCampoCompras, cartaoCompras, cepFormatado } from './formatos'

const VAZIO = { apelido: '', cep: '', cidade: '', uf: '', logradouro: '', numero: '', complemento: '', principal: false }

// Onde o usuário recebe. A IA só recebe CEP, cidade e UF; rua, número e complemento ficam aqui,
// para o usuário se lembrar de qual endereço é qual.
export default function EnderecosEntrega() {
  const { enderecos, loading, criar, editar, excluir } = useEnderecosEntrega()
  const [aberto, setAberto] = useState(false)
  const [expandido, setExpandido] = useState(false)
  const [editando, setEditando] = useState<EnderecoEntrega | null>(null)
  const [f, setF] = useState(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [cepMsg, setCepMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const cepAtual = useRef('')

  const abrirNovo = () => { setEditando(null); setF({ ...VAZIO, principal: enderecos.length === 0 }); setErro(null); setCepMsg(null); setAberto(true) }
  const abrirEdicao = (e: EnderecoEntrega) => {
    setEditando(e)
    setF({ apelido: e.apelido, cep: e.cep, cidade: e.cidade, uf: e.uf, logradouro: e.logradouro ?? '', numero: e.numero ?? '', complemento: e.complemento ?? '', principal: e.principal })
    setErro(null); setCepMsg(null); setAberto(true)
  }

  const salvar = async () => {
    setSalvando(true); setErro(null)
    const campos: CamposEndereco = {
      apelido: f.apelido.trim(), cep: f.cep.replace(/\D/g, ''), cidade: f.cidade.trim(), uf: f.uf.trim().toUpperCase(),
      logradouro: f.logradouro.trim() || null, numero: f.numero.trim() || null, complemento: f.complemento.trim() || null, principal: f.principal,
    }
    const res = editando ? await editar(editando.id, campos) : await criar(campos)
    setSalvando(false)
    if (!res.ok) { setErro(res.erro ?? 'Não foi possível salvar.'); return }
    setAberto(false)
  }

  const remover = async (e: EnderecoEntrega) => {
    if (!window.confirm(`Excluir o endereço "${e.apelido}"? As pesquisas que usavam esse endereço não poderão ser repetidas.`)) return
    await excluir(e.id)
  }

  // Ao completar os 8 dígitos, busca o endereço (ViaCEP). Cidade e UF sempre vêm do CEP; a rua só entra se estiver vazia.
  const digitarCep = async (valor: string) => {
    const cep = valor.replace(/\D/g, '').slice(0, 8)
    setF(s => ({ ...s, cep }))
    cepAtual.current = cep
    setCepMsg(null)
    if (cep.length !== 8) return
    setCepMsg({ ok: true, texto: 'Buscando endereço…' })
    try {
      const end = await buscarCep(cep)
      if (cepAtual.current !== cep) return // o usuário já mudou o CEP
      if (!end) { setCepMsg({ ok: false, texto: 'CEP não encontrado. Preencha cidade e UF.' }); return }
      setF(s => ({ ...s, cidade: end.cidade, uf: end.uf, logradouro: s.logradouro.trim() ? s.logradouro : end.logradouro }))
      setCepMsg({ ok: true, texto: [end.logradouro, end.bairro, `${end.cidade}/${end.uf}`].filter(Boolean).join(' · ') })
    } catch {
      if (cepAtual.current === cep) setCepMsg({ ok: false, texto: 'Não foi possível buscar o CEP agora. Preencha à mão.' })
    }
  }

  const set = (k: keyof typeof VAZIO) => (ev: React.ChangeEvent<HTMLInputElement>) => setF(s => ({ ...s, [k]: ev.target.value }))

  const principal = enderecos.find(e => e.principal) ?? enderecos[0]
  if (!loading && principal && !expandido && !aberto) {
    return (
      <section className="rounded-xl border px-4 py-3 flex items-center gap-3" style={cartaoCompras}>
        <MapPin size={16} style={{ color: '#00c896' }} aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[14px] truncate" style={{ color: '#e8eaf0' }}>
          Entrega em <strong className="font-medium">{principal.apelido}</strong>
          <span style={{ color: '#8b92a8' }}> — {principal.cidade}/{principal.uf}, CEP {cepFormatado(principal.cep)}{enderecos.length > 1 ? ` (+${enderecos.length - 1})` : ''}</span>
        </p>
        <button type="button" onClick={() => setExpandido(true)} className="px-3 py-1.5 rounded-lg text-[13px] border hover:bg-white/5 shrink-0" style={{ color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' }}>Gerenciar</button>
      </section>
    )
  }

  return (
    <section className="rounded-xl border p-4" style={cartaoCompras}>
      <div className="flex items-center gap-2 mb-1">
        <MapPin size={16} style={{ color: '#00c896' }} />
        <h2 className="text-[17px] font-semibold flex-1" style={{ color: '#e8eaf0' }}>Endereços de entrega</h2>
        {!aberto && principal && (
          <button type="button" onClick={() => setExpandido(false)} className="px-3 py-1.5 rounded-lg text-[14px] hover:bg-white/5" style={{ color: '#8b92a8' }}>Recolher</button>
        )}
        {!aberto && (
          <button type="button" onClick={abrirNovo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[14px] border hover:bg-white/5" style={{ color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' }}>
            <Plus size={14} /> Novo endereço
          </button>
        )}
      </div>
      <p className="text-[13px] mb-3" style={{ color: '#8b92a8' }}>
        O frete e o prazo mudam de um endereço para outro. Na pesquisa, a IA recebe só o CEP, a cidade e o estado; rua e número ficam apenas aqui.
      </p>

      {loading && <p className="text-[14px]" style={{ color: '#8b92a8' }}>Carregando…</p>}
      {!loading && enderecos.length === 0 && !aberto && (
        <p className="text-[14px]" style={{ color: '#aab1c5' }}>Cadastre ao menos um endereço para começar uma pesquisa.</p>
      )}

      <ul className="flex flex-col gap-2">
        {enderecos.map(e => (
          <li key={e.id} className="flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] flex items-center gap-1.5" style={{ color: '#e8eaf0' }}>
                {e.apelido}
                {e.principal && <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full" style={{ background: 'rgba(0,200,150,0.12)', color: '#00c896' }}><Star size={10} /> principal</span>}
              </p>
              <p className="text-[13px] truncate" style={{ color: '#8b92a8' }}>
                {[e.logradouro && `${e.logradouro}${e.numero ? `, ${e.numero}` : ''}`, e.complemento, `${e.cidade}/${e.uf}`, cepFormatado(e.cep)].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button type="button" onClick={() => abrirEdicao(e)} aria-label={`Editar ${e.apelido}`} className="p-1.5 rounded-lg hover:bg-white/5" style={{ color: '#8b92a8' }}><Pencil size={15} /></button>
            <button type="button" onClick={() => remover(e)} aria-label={`Excluir ${e.apelido}`} className="p-1.5 rounded-lg hover:bg-white/5" style={{ color: '#f87171' }}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>

      {aberto && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border p-3" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          <h3 className="text-[15px] font-medium" style={{ color: '#e8eaf0' }}>{editando ? 'Editar endereço' : 'Novo endereço'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input value={f.apelido} onChange={set('apelido')} maxLength={60} placeholder="Apelido (ex.: Casa, Trabalho)" aria-label="Apelido" className={campoCompras} style={estiloCampoCompras} />
            <div className="flex flex-col gap-1">
              <input value={f.cep} onChange={e => digitarCep(e.target.value)} inputMode="numeric" placeholder="CEP (8 dígitos)" aria-label="CEP" className={campoCompras} style={estiloCampoCompras} />
              {cepMsg && <span role="status" className="text-[12px]" style={{ color: cepMsg.ok ? '#8b92a8' : '#fbbf24' }}>{cepMsg.texto}</span>}
            </div>
            <input value={f.cidade} onChange={set('cidade')} maxLength={80} placeholder="Cidade" aria-label="Cidade" className={campoCompras} style={estiloCampoCompras} />
            <input value={f.uf} onChange={e => setF(s => ({ ...s, uf: e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() }))} placeholder="UF" aria-label="UF" className={campoCompras} style={estiloCampoCompras} />
            <input value={f.logradouro} onChange={set('logradouro')} maxLength={150} placeholder="Rua (opcional)" aria-label="Rua" className={campoCompras} style={estiloCampoCompras} />
            <div className="flex gap-3">
              <input value={f.numero} onChange={set('numero')} maxLength={20} placeholder="Número" aria-label="Número" className={campoCompras} style={estiloCampoCompras} />
              <input value={f.complemento} onChange={set('complemento')} maxLength={80} placeholder="Complemento" aria-label="Complemento" className={campoCompras} style={estiloCampoCompras} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-[14px]" style={{ color: '#e8eaf0' }}>
            <input type="checkbox" checked={f.principal} onChange={e => setF(s => ({ ...s, principal: e.target.checked }))} /> Endereço principal
          </label>
          {erro && <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{erro}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={salvar} disabled={salvando} className="px-4 py-2 rounded-lg text-[14px] font-semibold disabled:opacity-40" style={{ background: '#00c896', color: '#0a0f1a' }}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            <button type="button" onClick={() => setAberto(false)} className="px-4 py-2 rounded-lg text-[14px] border hover:bg-white/5" style={{ color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' }}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  )
}
