// src/pages/AdminAfiliadosPage.tsx
//
// Links de afiliados por marketplace — só para quem tem `usuarios.admin = true`.
// A proteção real é a RLS de config_afiliados (20261218000001) e o 403 da Edge Function
// `afiliados`; esta página só decide se mostra o conteúdo. Cada marketplace traz o passo a
// passo para se cadastrar no programa e os campos onde o admin informa o identificador e o
// modelo do link. O módulo de pesquisa de preços usa essa configuração para gerar os links.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ShieldAlert, ExternalLink, ChevronDown, ChevronRight, Check } from 'lucide-react'
import { useAdmin } from '../hooks/useAdmin'
import { useAfiliados, type ConfigAfiliado } from '../hooks/useAfiliados'
import { MARKETPLACES_AFILIADOS, montarLinkAfiliado, type MarketplaceAfiliado } from '../lib/marketplacesAfiliados'

const EXEMPLO_PRODUTO = 'https://www.exemplo.com.br/produto/123'

const campo = 'w-full rounded-lg px-3 py-2 text-[15px] outline-none border bg-transparent'
const estiloCampo = { color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' } as const

function CartaoMarketplace({ info, cfg, onSalvar, onRemover }: {
  info: MarketplaceAfiliado
  cfg: ConfigAfiliado | undefined
  onSalvar: (campos: { identificador: string | null; modelo_link: string | null; ativo: boolean; peso: number }) => Promise<string | null>
  onRemover: () => Promise<string | null>
}) {
  const [aberto, setAberto] = useState(false)
  const [identificador, setIdentificador] = useState(cfg?.identificador ?? '')
  const [modelo, setModelo] = useState(cfg?.modelo_link ?? '')
  const [ativo, setAtivo] = useState(cfg?.ativo ?? true)
  const [peso, setPeso] = useState(cfg?.peso ?? 5)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const configurado = !!cfg && (!!cfg.identificador || !!cfg.modelo_link)
  const alterado = (identificador.trim() || null) !== (cfg?.identificador ?? null)
    || (modelo.trim() || null) !== (cfg?.modelo_link ?? null) || ativo !== (cfg?.ativo ?? true) || peso !== (cfg?.peso ?? 5)
  const previa = montarLinkAfiliado({ identificador, modelo_link: modelo, ativo: true }, EXEMPLO_PRODUTO)

  const salvar = async () => {
    setOcupado(true); setMsg(null)
    const e = await onSalvar({ identificador: identificador.trim() || null, modelo_link: modelo.trim() || null, ativo, peso })
    setOcupado(false)
    setMsg(e ? { ok: false, texto: e } : { ok: true, texto: 'Salvo.' })
  }
  const limpar = async () => {
    if (!window.confirm(`Remover a configuração de ${info.nome}?`)) return
    setOcupado(true); setMsg(null)
    const e = await onRemover()
    setOcupado(false)
    if (e) setMsg({ ok: false, texto: e })
    else { setIdentificador(''); setModelo(''); setAtivo(true); setPeso(5); setMsg({ ok: true, texto: 'Removido.' }) }
  }

  return (
    <section className="rounded-xl border" style={{ background: '#1a1f2e', borderColor: 'rgba(255,255,255,0.06)' }}>
      <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto}
        className="w-full flex items-center gap-2 px-4 py-3 text-left">
        {aberto ? <ChevronDown size={16} style={{ color: '#8b92a8' }} /> : <ChevronRight size={16} style={{ color: '#8b92a8' }} />}
        <span className="text-[16px] font-medium flex-1" style={{ color: '#e8eaf0' }}>{info.nome}</span>
        <span className="text-[12px] px-2 py-0.5 rounded-full"
          style={configurado
            ? { background: 'rgba(0,200,150,0.12)', color: '#00c896' }
            : { background: 'rgba(255,255,255,0.06)', color: '#8b92a8' }}>
          {configurado ? (cfg?.ativo === false ? 'Desativado' : 'Configurado') : 'Não configurado'}
        </span>
      </button>

      {aberto && (
        <div className="px-4 pb-4 flex flex-col gap-4">
          <div>
            <h3 className="text-[14px] font-semibold mb-1.5" style={{ color: '#e8eaf0' }}>Como cadastrar</h3>
            <ol className="list-decimal pl-5 flex flex-col gap-1.5 text-[14px]" style={{ color: '#aab1c5' }}>
              {info.passos.map(p => <li key={p}>{p}</li>)}
            </ol>
            {info.portal && (
              <a href={info.portal.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 text-[14px] hover:underline" style={{ color: '#60a5fa' }}>
                {info.portal.rotulo} <ExternalLink size={13} />
              </a>
            )}
            {info.observacao && <p className="mt-2 text-[13px]" style={{ color: '#8b92a8' }}>{info.observacao}</p>}
          </div>

          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[14px]" style={{ color: '#e8eaf0' }}>{info.rotuloId}</span>
              <input value={identificador} onChange={e => setIdentificador(e.target.value)} maxLength={200}
                className={campo} style={estiloCampo} autoComplete="off" spellCheck={false} />
              <span className="text-[12px]" style={{ color: '#8b92a8' }}>{info.ajudaId}</span>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[14px]" style={{ color: '#e8eaf0' }}>Modelo do link</span>
              <input value={modelo} onChange={e => setModelo(e.target.value)} maxLength={1000}
                placeholder={info.exemploModelo || 'Em branco: o painel entrega o link pronto'}
                className={`${campo} font-mono text-[13px]`} style={estiloCampo} autoComplete="off" spellCheck={false} />
              <span className="text-[12px]" style={{ color: '#8b92a8' }}>
                Use <b>{'{url}'}</b> para o endereço do produto, <b>{'{url_codificada}'}</b> quando o endereço vai dentro de um parâmetro e <b>{'{id}'}</b> para o identificador acima. O resultado precisa ser um endereço https.
              </span>
              {info.exemploModelo && modelo.trim() !== info.exemploModelo && (
                <button type="button" onClick={() => setModelo(info.exemploModelo)}
                  className="self-start text-[12px] hover:underline" style={{ color: '#60a5fa' }}>Usar o modelo sugerido</button>
              )}
            </label>

            {modelo.trim() && (
              <p className="text-[13px] break-all" style={{ color: '#8b92a8' }}>
                Prévia com {EXEMPLO_PRODUTO}:{' '}
                {previa
                  ? <span className="font-mono" style={{ color: '#aab1c5' }}>{previa}</span>
                  : <span style={{ color: '#fbbf24' }}>preencha o identificador e confira o modelo para ver o link.</span>}
              </p>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-[14px]" style={{ color: '#e8eaf0' }}>Peso do marketplace</span>
              <select value={peso} onChange={e => setPeso(Number(e.target.value))} className={`${campo} w-28`} style={estiloCampo}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n} style={{ color: '#0a0f1a' }}>{n}</option>)}
              </select>
              <span className="text-[12px]" style={{ color: '#8b92a8' }}>De 1 a 10 (padrão 5). Quanto maior o peso, mais o assistente prefere esta loja quando as ofertas forem parecidas.</span>
            </label>

            <label className="flex items-center gap-2 text-[14px]" style={{ color: '#e8eaf0' }}>
              <input type="checkbox" checked={ativo} onChange={e => setAtivo(e.target.checked)} />
              Usar este marketplace nas pesquisas
            </label>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={salvar} disabled={ocupado || !alterado}
              className="px-4 py-2 rounded-lg text-[14px] font-semibold disabled:opacity-40"
              style={{ background: '#00c896', color: '#0a0f1a' }}>
              {ocupado ? 'Salvando…' : 'Salvar'}
            </button>
            {cfg && (
              <button type="button" onClick={limpar} disabled={ocupado}
                className="px-4 py-2 rounded-lg text-[14px] border disabled:opacity-40"
                style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}>Remover</button>
            )}
            {msg && (
              <span role="status" className="text-[13px] flex items-center gap-1" style={{ color: msg.ok ? '#00c896' : '#f87171' }}>
                {msg.ok && <Check size={13} />}{msg.texto}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default function AdminAfiliadosPage() {
  const isAdmin = useAdmin()
  const { configs, loading, erro, salvar, remover } = useAfiliados(isAdmin)

  if (!isAdmin) {
    return (
      <div className="p-6 flex flex-col items-center justify-center text-center" style={{ minHeight: '50vh' }}>
        <ShieldAlert size={40} style={{ color: '#8b92a8' }} className="mb-3" />
        <p className="text-[17px]" style={{ color: '#e8eaf0' }}>Acesso restrito</p>
        <p className="text-[15px] mt-1" style={{ color: '#8b92a8' }}>Esta página é só para administradores.</p>
      </div>
    )
  }

  const porSlug = new Map(configs.map(c => [c.marketplace, c]))

  return (
    <div className="p-5 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-1">
        <Link to="/perfil" className="p-1.5 rounded-lg hover:bg-white/5 transition-colors" style={{ color: '#8b92a8' }} aria-label="Voltar ao perfil">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="text-[22px] font-semibold" style={{ color: '#e8eaf0' }}>Links de afiliados</h1>
      </div>
      <p className="text-[14px] mb-4" style={{ color: '#8b92a8' }}>
        O assistente de compras usa estes dados para transformar o link de cada produto encontrado em link de afiliado.
        Abra um marketplace para ver como se cadastrar no programa e informar o seu identificador.
        O que você salvar aqui vale para todos os usuários; o identificador de afiliado não é secreto, pois aparece em qualquer link gerado.
      </p>

      <section className="rounded-xl border p-4 mb-4 text-[14px]" style={{ background: '#1a1f2e', borderColor: 'rgba(255,255,255,0.06)', color: '#aab1c5' }}>
        <h2 className="text-[15px] font-semibold mb-1.5" style={{ color: '#e8eaf0' }}>Como funciona o modelo do link</h2>
        <p>
          O modelo diz como montar o link de afiliado a partir do link do produto. Exemplo da Amazon: <span className="font-mono" style={{ color: '#e8eaf0' }}>{'{url}?tag={id}'}</span>.
          Para descobrir o seu, gere um link de afiliado no painel do programa e troque o endereço do produto por <b>{'{url}'}</b> (ou <b>{'{url_codificada}'}</b>) e o seu código por <b>{'{id}'}</b>.
          Se o painel só entrega links curtos prontos, um por produto, deixe o modelo em branco.
        </p>
        <p className="mt-2">Cada programa tem regras próprias de uso e de aprovação. Leia os termos do programa antes de divulgar links.</p>
      </section>

      {erro && <p role="alert" className="text-[14px] mb-3" style={{ color: '#f87171' }}>{erro.message}</p>}
      {loading && <p className="text-[14px] mb-3" style={{ color: '#8b92a8' }}>Carregando…</p>}

      <div className="flex flex-col gap-3">
        {MARKETPLACES_AFILIADOS.map(info => {
          const cfg = porSlug.get(info.slug)
          return (
            <CartaoMarketplace key={info.slug} info={info} cfg={cfg}
              onSalvar={async campos => { const r = await salvar(info.slug, campos); return r.ok ? null : (r.erro ?? 'Não foi possível salvar.') }}
              onRemover={async () => { const r = await remover(info.slug); return r.ok ? null : (r.erro ?? 'Não foi possível remover.') }} />
          )
        })}
      </div>
    </div>
  )
}
