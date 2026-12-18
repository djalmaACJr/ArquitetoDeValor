import { useState } from 'react'
import { Search } from 'lucide-react'
import type { EnderecoEntrega, CriteriosCompra, CondicaoCompra, PrioridadeCompra } from '../../types'
import type { FontesCompra } from '../../hooks/useCompras'
import { campoCompras, estiloCampoCompras, cartaoCompras, cepFormatado } from './formatos'

interface LojaOpcao { slug: string; nome: string }

interface Props {
  enderecos: EnderecoEntrega[]
  lojas: LojaOpcao[]
  fontes: FontesCompra | null
  ocupado: boolean
  /** Devolve a mensagem de erro, ou null se deu certo. */
  onIniciar: (criterios: CriteriosCompra, enderecoId: string) => Promise<string | null>
}

const numero = (t: string): number | undefined => {
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  return t.trim() && Number.isFinite(n) && n >= 0 ? n : undefined
}

// A "entrevista": perguntas simples sobre o que o usuário quer. As respostas viram os critérios da pesquisa.
// Frase que diz de onde vêm as ofertas (lojas integradas gratuitas e/ou a IA do usuário, que usa a chave dele).
function descreverFontes(f: FontesCompra | null): string {
  if (!f) return ''
  const lojasApi = [f.mercadolivre && 'Mercado Livre', f.amazon && 'Amazon'].filter(Boolean).join(' e ')
  if (lojasApi && f.ia) return `A pesquisa consulta direto o ${lojasApi} (preço e frete reais) e a IA que você cadastrou procura nas demais lojas — essa parte conta no uso da sua chave.`
  if (lojasApi) return `A pesquisa consulta direto o ${lojasApi}, sem custo para você. Para incluir outras lojas, cadastre uma IA (Claude, GPT ou Gemini) em Perfil → Integração com IA.`
  if (f.ia) return 'A pesquisa usa a IA que você cadastrou em Perfil → Integração com IA (Claude, GPT ou Gemini) e conta no uso da sua chave.'
  return 'Para pesquisar, cadastre uma IA com busca na web (Claude, GPT ou Gemini) em Perfil → Integração com IA.'
}

export default function EntrevistaCompra({ enderecos, lojas, fontes, ocupado, onIniciar }: Props) {
  const principal = enderecos.find(e => e.principal) ?? enderecos[0]
  const [produto, setProduto] = useState('')
  const [detalhes, setDetalhes] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [condicao, setCondicao] = useState<CondicaoCompra>('NOVO')
  const [prioridade, setPrioridade] = useState<PrioridadeCompra>('EQUILIBRIO')
  const [prazo, setPrazo] = useState('')
  const [enderecoId, setEnderecoId] = useState('')
  const [escolhidas, setEscolhidas] = useState<string[] | null>(null) // null = todas
  const [erro, setErro] = useState<string | null>(null)

  const endereco = enderecoId || principal?.id || ''
  const lojasMarcadas = escolhidas ?? lojas.map(l => l.slug)
  const alternarLoja = (slug: string) => setEscolhidas(lojasMarcadas.includes(slug) ? lojasMarcadas.filter(s => s !== slug) : [...lojasMarcadas, slug])

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setErro(null)
    if (!produto.trim()) { setErro('Diga o que você quer comprar.'); return }
    if (!endereco) { setErro('Cadastre e escolha um endereço de entrega.'); return }
    const pmin = numero(min), pmax = numero(max)
    if (pmin != null && pmax != null && pmin > pmax) { setErro('O preço mínimo não pode ser maior que o máximo.'); return }
    const criterios: CriteriosCompra = { produto: produto.trim(), condicao, prioridade }
    if (detalhes.trim()) criterios.detalhes = detalhes.trim()
    if (pmin != null) criterios.preco_min = pmin
    if (pmax != null) criterios.preco_max = pmax
    const dias = numero(prazo)
    if (dias != null) criterios.prazo_max_dias = Math.round(dias)
    if (lojas.length > 0 && lojasMarcadas.length > 0 && lojasMarcadas.length < lojas.length) criterios.lojas = lojasMarcadas
    const e = await onIniciar(criterios, endereco)
    // Mantém as respostas preenchidas (mesmo com sucesso): repesquisar com um ajuste pequeno
    // (faixa de preço, loja, prazo) não deve exigir digitar tudo de novo.
    if (e) setErro(e)
  }

  const opcoes = <T extends string>(valor: T, set: (v: T) => void, lista: [T, string][]) => (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      {lista.map(([v, r]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => set(v)}
          className="px-3 py-1.5 rounded-full text-[14px] border transition-colors"
          style={valor === v ? { color: '#00c896', borderColor: 'rgba(0,200,150,0.4)', background: 'rgba(0,200,150,0.08)' } : { color: '#aab1c5', borderColor: 'rgba(255,255,255,0.1)' }}>
          {r}
        </button>
      ))}
    </div>
  )

  const rotulo = 'text-[14px] font-medium'
  const dica = { color: '#8b92a8' } as const

  return (
    <form onSubmit={enviar} className="rounded-xl border p-4 sm:p-5 flex flex-col gap-5" style={cartaoCompras}>
      <div className="flex flex-col gap-2">
        <label htmlFor="compra-produto" className="text-[17px] font-semibold" style={{ color: '#e8eaf0' }}>O que você quer comprar?</label>
        <input id="compra-produto" value={produto} onChange={e => setProduto(e.target.value)} maxLength={200} placeholder="Ex.: máquina de lavar 11 kg, tênis de corrida, geladeira frost free"
          className={`${campoCompras} !text-[16px] !py-2.5`} style={estiloCampoCompras} />
        <label htmlFor="compra-detalhes" className="text-[13px]" style={dica}>Algo que não pode faltar? Marca, modelo, tamanho, cor… (opcional)</label>
        <textarea id="compra-detalhes" value={detalhes} onChange={e => setDetalhes(e.target.value)} maxLength={1000} rows={2}
          placeholder="Ex.: lava e seca, horizontal, branca" className={campoCompras} style={estiloCampoCompras} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
        <fieldset className="flex flex-col gap-1.5">
          <legend className={rotulo} style={{ color: '#e8eaf0' }}>Quanto quer gastar? <span className="font-normal" style={dica}>(opcional)</span></legend>
          <div className="flex items-center gap-2 mt-1.5">
            <input value={min} onChange={e => setMin(e.target.value)} inputMode="decimal" placeholder="De R$" aria-label="Preço mínimo" className={campoCompras} style={estiloCampoCompras} />
            <span style={dica}>até</span>
            <input value={max} onChange={e => setMax(e.target.value)} inputMode="decimal" placeholder="Até R$" aria-label="Preço máximo" className={campoCompras} style={estiloCampoCompras} />
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-prazo" className={rotulo} style={{ color: '#e8eaf0' }}>Prazo máximo de entrega <span className="font-normal" style={dica}>(opcional)</span></label>
          <div className="flex items-center gap-2 mt-1.5">
            <input id="compra-prazo" value={prazo} onChange={e => setPrazo(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Ex.: 7" className={`${campoCompras} !w-24`} style={estiloCampoCompras} />
            <span style={dica}>dias</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={rotulo} style={{ color: '#e8eaf0' }}>Novo ou usado?</span>
          {opcoes(condicao, setCondicao, [['NOVO', 'Só novo'], ['USADO', 'Usado ou seminovo'], ['QUALQUER', 'Tanto faz']])}
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={rotulo} style={{ color: '#e8eaf0' }}>O que pesa mais na escolha?</span>
          {opcoes(prioridade, setPrioridade, [['PRECO', 'Menor preço (com frete)'], ['EQUILIBRIO', 'Preço e prazo'], ['PRAZO', 'Chegar rápido']])}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="compra-endereco" className={rotulo} style={{ color: '#e8eaf0' }}>Entregar em</label>
          <select id="compra-endereco" value={endereco} onChange={e => setEnderecoId(e.target.value)} className={campoCompras} style={estiloCampoCompras} disabled={enderecos.length === 0}>
            {enderecos.length === 0 && <option value="">Cadastre um endereço acima</option>}
            {enderecos.map(e => <option key={e.id} value={e.id} style={{ color: '#0a0f1a' }}>{e.apelido} — {e.cidade}/{e.uf} ({cepFormatado(e.cep)})</option>)}
          </select>
        </div>

        {lojas.length > 0 && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className={rotulo} style={{ color: '#e8eaf0' }}>Em quais lojas procurar?</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-1.5">
              {lojas.map(l => (
                <label key={l.slug} className="flex items-center gap-1.5 text-[14px]" style={{ color: '#e8eaf0' }}>
                  <input type="checkbox" checked={lojasMarcadas.includes(l.slug)} onChange={() => alternarLoja(l.slug)} /> {l.nome}
                </label>
              ))}
            </div>
            {lojasMarcadas.length > 0 && lojasMarcadas.length < lojas.length
              ? <span className="text-[13px]" style={dica}>Só as lojas marcadas serão consultadas.</span>
              : fontes?.ia && <span className="text-[13px]" style={dica}>Com todas marcadas, a IA também pode mostrar outras lojas confiáveis.</span>}
          </fieldset>
        )}
      </div>

      {erro && <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{erro}</p>}
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" disabled={ocupado} className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-[15px] font-semibold disabled:opacity-60" style={{ background: '#00c896', color: '#0a0f1a' }}>
          <Search size={16} /> {ocupado ? 'Pesquisando…' : 'Pesquisar'}
        </button>
        <span role="status" aria-live="polite" className="text-[13px]" style={dica}>{ocupado ? 'Consultando as lojas. Pode levar até 2 minutos.' : ''}</span>
      </div>
      <p className="text-[13px]" style={dica}>{descreverFontes(fontes)}</p>
    </form>
  )
}
