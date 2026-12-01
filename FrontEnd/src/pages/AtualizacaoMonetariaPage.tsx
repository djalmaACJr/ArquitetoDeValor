// Atualização monetária: corrige um valor pelo IPCA entre dois meses. Cálculo puro em
// lib/atualizacaoMonetaria.ts; a série mensal do IPCA vem de useIndicesEconomicos (histórico desde 2006).
import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_ATUALIZACAO } from '../lib/iconesCalculadoras'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { InputMoeda, Field } from '../components/ui/shared'
import { MonthPicker } from '../components/ui/MonthPicker'
import { useIndicesEconomicos } from '../hooks/useIndicesEconomicos'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL, hojeLocal, proximoMes } from '../lib/utils'
import { atualizarValor, agruparPorAno, competenciaDe, mediaMensalUltimos12 } from '../lib/atualizacaoMonetaria'

const MUTED = '#8b92a8'
const VERDE = '#00c896'
const AMBAR = '#f0b429'

const pct = (v: number, casas = 2) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
const mesAno = (c: string) => `${c.slice(5, 7)}/${c.slice(0, 4)}`


export default function AtualizacaoMonetariaPage() {
  const { serie, loading } = useIndicesEconomicos(['IPCA'], '2006-01', true, true)
  const ipca = useMemo(() => serie('IPCA'), [serie])
  const [valor, setValor] = useState<number | null>(1000)
  // Padrão: o período termina no último mês com IPCA oficial e começa 12 meses antes. Só vira estado
  // quando o usuário escolhe; meses futuros (depois do último oficial) são estimativa.
  const [inicioSel, setInicioSel] = useState<string | null>(null)
  const [fimSel, setFimSel] = useState<string | null>(null)
  const [projetar, setProjetar] = useState(true)
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  const ultima = ipca.length ? ipca[ipca.length - 1].competencia : null
  const primeira = ipca.length ? ipca[0].competencia : '2006-01'   // 1º mês que temos no banco
  const fim = fimSel ?? ultima ?? hojeLocal().slice(0, 7)
  const inicioPadrao = proximoMes(fim, -12)
  const inicio = inicioSel ?? (inicioPadrao < primeira ? primeira : inicioPadrao)
  const compIni = competenciaDe(inicio), compFim = competenciaDe(fim)
  const mediaMensal = mediaMensalUltimos12(ipca)
  const fimAlemDaSerie = ultima != null && compFim > ultima

  const alternarAno = (ano: string) => setAbertos((prev) => { const n = new Set(prev); if (n.has(ano)) n.delete(ano); else n.add(ano); return n })
  const res = atualizarValor(ipca, valor ?? 0, compIni, compFim, { projecaoMensalPct: projetar ? mediaMensal : null })
  const anos = agruparPorAno(res.linhas)

  const ctxAtualizado = Math.round(res.valorAtualizado * 100) / 100
  const ctxInflacao = Math.round(res.inflacaoAcumuladaPct * 100) / 100
  const ctxProjetados = res.mesesProjetados
  const nMeses = res.linhas.length
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · Atualização monetária',
    descricao: 'Correção de um valor pelo IPCA entre duas datas',
    dados: {
      valor, data_inicial: inicio, data_final: fim,
      valor_atualizado: ctxAtualizado,
      inflacao_acumulada_pct: ctxInflacao,
      meses: nMeses, meses_projetados: ctxProjetados,
    },
  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  }), [valor, inicio, fim, ctxAtualizado, ctxInflacao, nMeses, ctxProjetados]))

  const mensagemErro =
    res.erro === 'PERIODO_INVERTIDO' ? 'O mês final precisa ser igual ou posterior ao mês inicial.'
    : res.erro === 'ANTES_DA_SERIE' ? `O histórico do IPCA começa em ${mesAno(primeira)}: escolha um mês inicial a partir dele.`
    : null

  return (
    <div className="p-5">
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_ATUALIZACAO size={20} className="text-av-green" aria-hidden="true" />Calculadoras</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Informe um valor e o mês/ano inicial e final. Corrigimos o valor pelo <b>IPCA</b> (IBGE) mês a mês, para você saber quanto ele equivale em dinheiro do mês final.</p>
          <p>Como o IPCA é mensal, o período é informado em <b>mês e ano</b>. O cálculo inclui o <b>mês inicial e o mês final</b> (mesma regra da calculadora do Banco Central).</p>
        </BotaoAjuda>
      </div>
      <CalculadorasAbas />

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <div className="rounded-xl border border-white/10 bg-[#1a1f2e] p-4">
          <h2 className="text-[15px] font-semibold text-white mb-3">Atualização monetária pelo IPCA</h2>
          <div className="space-y-3">
            <Field label="Valor">
              <InputMoeda value={valor} onChange={setValor} placeholder="R$ 0,00" aria-label="Valor" />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Mês/ano inicial">
                <div data-testid="mes-inicial"><MonthPicker value={inicio} min={primeira} onChange={setInicioSel} /></div>
              </Field>
              <Field label="Mês/ano final">
                <div data-testid="mes-final"><MonthPicker value={fim} min={primeira} onChange={setFimSel} /></div>
              </Field>
            </div>
            <p className="text-[12.5px]" style={{ color: MUTED }} data-testid="atualizacao-cobertura">
              IPCA oficial de {mesAno(primeira)} a {ultima ? mesAno(ultima) : '—'}. Meses depois disso são <b style={{ color: AMBAR }}>estimativa</b>.
            </p>
            {fimAlemDaSerie && (
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" checked={projetar} onChange={(e) => setProjetar(e.target.checked)}
                  className="mt-1 accent-[#00c896]" disabled={mediaMensal == null} />
                <span className="text-[14px] text-white">
                  Estimar os meses futuros (sem IPCA oficial)
                  <span className="block text-[12.5px]" style={{ color: MUTED }}>
                    O último IPCA oficial é {ultima ? mesAno(ultima) : '—'}. Os meses seguintes usam a média dos últimos 12 meses
                    {mediaMensal != null ? ` (${pct(mediaMensal)} ao mês)` : ''}.
                  </span>
                </span>
              </label>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#1a1f2e] p-4" data-testid="atualizacao-resultado">
          <h2 className="text-[15px] font-semibold text-white mb-3">Resultado</h2>
          {loading && <p className="text-[14px]" style={{ color: MUTED }}>Carregando o IPCA…</p>}
          {!loading && ipca.length === 0 && <p className="text-[14px]" style={{ color: AMBAR }}>Não foi possível carregar a série do IPCA agora.</p>}
          {mensagemErro && <p className="text-[14px]" style={{ color: AMBAR }}>{mensagemErro}</p>}
          {!loading && ipca.length > 0 && !mensagemErro && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
                  <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Valor em {mesAno(compIni)}</p>
                  <p className="text-[20px] font-bold text-white">{formatBRL(valor ?? 0)}</p>
                </div>
                <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
                  <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Valor atualizado em {mesAno(res.ate)}</p>
                  <p className="text-[20px] font-bold" style={{ color: VERDE }} data-testid="valor-atualizado">{formatBRL(res.valorAtualizado)}</p>
                </div>
                <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
                  <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Correção</p>
                  <p className="text-[20px] font-bold text-white">{formatBRL(res.diferenca)}</p>
                </div>
                <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
                  <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Inflação acumulada</p>
                  <p className="text-[20px] font-bold text-white" data-testid="inflacao-acumulada">{pct(res.inflacaoAcumuladaPct, 4)}</p>
                  <p className="text-[12px]" style={{ color: MUTED }}>Fator {res.fator.toFixed(6)} · {res.linhas.length} {res.linhas.length === 1 ? 'mês' : 'meses'}</p>
                </div>
              </div>
              {res.mesesProjetados > 0 && (
                <p className="text-[13px] mt-3" style={{ color: AMBAR }}>
                  {res.mesesProjetados} {res.mesesProjetados === 1 ? 'mês é projeção' : 'meses são projeção'} (sem IPCA divulgado): o resultado é uma estimativa.
                </p>
              )}
              {res.parcial && (
                <p className="text-[13px] mt-3" style={{ color: AMBAR }}>
                  O mês final é posterior ao último IPCA divulgado ({ultima ? mesAno(ultima) : '—'}); o cálculo vai só até {mesAno(res.ate)}. Marque "Estimar os meses futuros" para calcular até o mês final.
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {res.linhas.length > 0 && !mensagemErro && (
        <div className="rounded-xl border border-white/10 bg-[#1a1f2e] p-4 mb-4">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Ano a ano</h2>
              <p className="text-[12.5px]" style={{ color: MUTED }}>
                IPCA por ano e valor corrigido ao fim de cada um, a partir de {mesAno(compIni)}. Clique no ano para ver mês a mês.
              </p>
            </div>
            <div className="flex gap-1.5">
              <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={() => setAbertos(new Set(anos.map((g) => g.ano)))}>Expandir tudo</button>
              <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={() => setAbertos(new Set())}>Recolher tudo</button>
            </div>
          </div>
          <div className="max-h-[32rem] overflow-auto rounded-lg border border-white/10">
            <table className="w-full text-[14px]" data-testid="atualizacao-tabela">
              <thead className="sticky top-0 bg-[#1a1f2e]">
                <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                  <th className="py-2 px-3">Período</th>
                  <th className="py-2 px-3 text-right">IPCA</th>
                  <th className="py-2 px-3 text-right">Acumulado</th>
                  <th className="py-2 px-3 text-right">Valor atualizado</th>
                </tr>
              </thead>
              <tbody>
                {anos.map((g) => {
                  const aberto = abertos.has(g.ano)
                  const Seta = aberto ? ChevronDown : ChevronRight
                  return (
                    <Fragment key={g.ano}>
                      <tr className="border-t border-white/10 bg-white/[0.03] cursor-pointer hover:bg-white/[0.06]"
                        data-testid="atualizacao-ano" onClick={() => alternarAno(g.ano)}>
                        <td className="py-2 px-3 font-semibold text-white">
                          <button className="inline-flex items-center gap-1.5" aria-expanded={aberto}
                            aria-label={`${aberto ? 'Recolher' : 'Expandir'} ${g.ano}`}>
                            <Seta size={15} />{g.ano}
                          </button>
                          <span className="ml-2 text-[12px] font-normal" style={{ color: MUTED }}>
                            {g.linhas.length} {g.linhas.length === 1 ? 'mês' : 'meses'}
                          </span>
                          {g.projetados > 0 && <span className="ml-1.5 text-[11.5px]" style={{ color: AMBAR }}>{g.projetados} projetado{g.projetados > 1 ? 's' : ''}</span>}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold" style={{ color: g.projetados > 0 ? AMBAR : undefined }}>{pct(g.ipcaAnoPct)}</td>
                        <td className="py-2 px-3 text-right">{pct(g.acumuladoPct)}</td>
                        <td className="py-2 px-3 text-right font-semibold text-white">{formatBRL(g.valor)}</td>
                      </tr>
                      {aberto && g.linhas.map((l) => (
                        <tr key={l.competencia} className="border-t border-white/5" data-testid="atualizacao-mes">
                          <td className="py-1.5 pl-9 pr-3 text-white/80">
                            {mesAno(l.competencia)}{l.projetado && <span className="ml-1.5 text-[11.5px]" style={{ color: AMBAR }}>projetado</span>}
                          </td>
                          <td className="py-1.5 px-3 text-right" style={{ color: l.projetado ? AMBAR : undefined }}>{pct(l.taxa)}</td>
                          <td className="py-1.5 px-3 text-right">{pct(l.acumuladoPct)}</td>
                          <td className="py-1.5 px-3 text-right text-white">{formatBRL(l.valor)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="text-[12.5px]" style={{ color: MUTED }}>
        Fonte: IPCA do IBGE (série do Banco Central). Estimativa informativa — para fins jurídicos ou contratuais, confira o índice previsto no contrato.
      </p>
    </div>
  )
}
