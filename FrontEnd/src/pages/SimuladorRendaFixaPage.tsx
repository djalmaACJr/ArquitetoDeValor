// Simulador/comparador de renda fixa: informa valor, prazo, tipo (CDB, LCI…) e se o
// aporte é único ou periódico; mostra saldo bruto/líquido e compara com os demais
// produtos. Cálculo puro em lib/simuladorRendaFixa.ts (nenhum dado do usuário é
// salvo nem enviado — só os índices públicos vêm da API).
import { useMemo, useState } from 'react'
import {
  Chart as ChartJS, CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Legend,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import type { ChartData, ChartOptions } from 'chart.js'
import { RotateCcw } from 'lucide-react'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import TutorialTour from '../components/ui/TutorialTour'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_RENDA_FIXA } from '../lib/iconesCalculadoras'
import RendimentoDiario from '../components/ui/RendimentoDiario'
import { Input, InputMoeda, Segmented, SelectDark, Field } from '../components/ui/shared'
import { useSimuladorRendaFixa } from '../hooks/useSimuladorRendaFixa'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL, hojeLocal } from '../lib/utils'
import { diasDeMeses, aliquotaIR, pctCdiTributadoEquivalente, mesesParaAnosMeses, diasParaAnosMeses } from '../lib/irRendaFixa'
import { PRODUTOS_PADRAO, converterPrazo, type BaseRendimento, type ProdutoId, type UnidadePrazo } from '../lib/simuladorRendaFixa'
import { TUTORIAL_INVESTIMENTOS_SIMULADOR } from '../lib/tutoriaisPaginas'

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Legend)

const MUTED = '#8b92a8'
const VERDE = '#00c896'
const CORES = ['#00c896', '#4da6ff', '#f0b429', '#a78bfa', '#f87171']

const UNIDADE_TAXA: Record<BaseRendimento, string> = {
  CDI_PCT: '% do CDI', SELIC_PCT: '% da Selic', PRE: '% a.a.', IPCA_MAIS: 'IPCA + % a.a.', POUPANCA: '',
}

// Data (YYYY-MM-DD) + k meses (mantém o dia; limita ao último dia do mês) — ou + dias corridos no ponto fracionário final.
function dataEm(inicio: string, mes: number, dias: number): string {
  const [y, m, d] = inicio.split('-').map(Number)
  let alvo: Date
  if (Number.isInteger(mes)) {
    alvo = new Date(y, m - 1 + mes, 1)
    alvo.setDate(Math.min(d, new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()))
  } else {
    alvo = new Date(y, m - 1, d + dias)
  }
  return `${String(alvo.getDate()).padStart(2, '0')}/${String(alvo.getMonth() + 1).padStart(2, '0')}/${alvo.getFullYear()}`
}

const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0 }
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

function Card({ children, className = '', ...rest }: { children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-xl border border-white/10 bg-[#1a1f2e] p-4 ${className}`} {...rest}>{children}</div>
}

function Destaque({ titulo, valor, cor = '#e8eaf0', sub }: { titulo: string; valor: string; cor?: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
      <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>{titulo}</p>
      <p className="text-[20px] font-bold" style={{ color: cor }}>{valor}</p>
      {sub && <p className="text-[12px]" style={{ color: MUTED }}>{sub}</p>}
    </div>
  )
}

export default function SimuladorRendaFixaPage() {
  const s = useSimuladorRendaFixa()
  const [dataInicio, setDataInicio] = useState(hojeLocal())
  const [aba, setAba] = useState<'RES' | 'DIAS'>('RES')
  const { form, setForm, premissas, premEdit, setPremEdit, taxas, setTaxas, produtos, entrada, linhas } = s
  const escolhido = linhas.find((l) => l.escolhido)
  const prodEsc = produtos.find((p) => p.id === form.escolhido)!
  const dias = diasDeMeses(entrada.meses)
  const emDias = form.prazoUnidade === 'D'
  const tituloPrazo = emDias ? `${dias} dias` : `${entrada.meses} ${entrada.meses === 1 ? 'mês' : 'meses'}`
  // Conversão exibida abaixo do campo de prazo: anos e meses do período informado.
  const prazoPorExtenso = emDias
    ? `${dias} dias = ${diasParaAnosMeses(dias)} (ano comercial de 360 dias). O IR usa ${dias} dias corridos.`
    : `= ${mesesParaAnosMeses(entrada.meses)} (${dias} dias corridos).`
  const prazoAbaixoDoMinimo = emDias && form.prazo < 30

  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · Renda fixa',
    descricao: 'Simulação de rendimento bruto e líquido de renda fixa, comparando produtos',
    dados: {
      prazo_meses: entrada.meses, valor_inicial: entrada.valorInicial, aporte_mensal: entrada.aporteMensal,
      produto: form.escolhido, premissas,
      resultado: linhas.map((l) => ({
        produto: l.produto.label, saldo_bruto: Math.round(l.saldoBruto), ir: Math.round(l.ir), saldo_liquido: Math.round(l.saldoLiquido),
      })),
    },
  }), [entrada.meses, entrada.valorInicial, entrada.aporteMensal, form.escolhido, premissas, linhas]))

  const grafico = useMemo((): ChartData<'line'> | null => {
    if (!linhas.length) return null
    const ids = new Set<ProdutoId>([form.escolhido])
    // escolhido + 3 melhores; resultados idênticos (ex.: LCI e LCA) viram uma linha só, pra uma não esconder a outra
    const distintos = linhas.filter((l, i) => l.escolhido || !linhas.slice(0, i).some((o) => Math.abs(o.saldoLiquido - l.saldoLiquido) < 0.005))
    for (const l of distintos) { if (ids.size >= 4) break; ids.add(l.produto.id) }
    const sel = distintos.filter((l) => ids.has(l.produto.id))
    return {
      labels: sel[0].evolucao.map((p) => `${Number(p.mes.toFixed(1))}`),
      datasets: sel.map((l, i) => ({
        label: l.produto.label,
        data: l.evolucao.map((p) => Math.round(p.liquido * 100) / 100),
        borderColor: CORES[i % CORES.length], backgroundColor: CORES[i % CORES.length],
        borderWidth: l.escolhido ? 3 : 1.5, pointRadius: 0, tension: 0.2,
      })),
    }
  }, [linhas, form.escolhido])

  const opcoes: ChartOptions<'line'> = {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { labels: { color: MUTED } },
      tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${formatBRL(Number(c.parsed.y))}`, title: (it) => `Mês ${it[0].label}` } },
    },
    scales: {
      x: { ticks: { color: MUTED, maxTicksLimit: 12 }, grid: { color: 'rgba(255,255,255,0.05)' }, title: { display: true, text: 'meses', color: MUTED } },
      y: { ticks: { color: MUTED, callback: (v) => formatBRL(Number(v)) }, grid: { color: 'rgba(255,255,255,0.05)' } },
    },
  }

  // Taxa equivalente: mostra só quando o escolhido é isento (LCI/LCA) ou CDI tributado.
  const equivalente = prodEsc.base === 'CDI_PCT'
    ? (prodEsc.isento
        ? `${pct(prodEsc.taxa)} do CDI isento ≡ ${pct(pctCdiTributadoEquivalente(prodEsc.taxa, dias))} do CDI num CDB (IR de ${pct(aliquotaIR(dias) * 100)} para ${dias} dias).`
        : `${pct(prodEsc.taxa)} do CDI num CDB ≡ ${pct(prodEsc.taxa * (1 - aliquotaIR(dias)))} do CDI isento (LCI/LCA) para ${dias} dias.`)
    : null

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_RENDA_FIXA size={20} className="text-av-green" aria-hidden="true" />Calculadoras</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Informe o valor, o prazo e o produto. Mostramos o saldo bruto e líquido e comparamos com os outros produtos, com os <b>mesmos aportes e prazo</b>.</p>
          <p>O IR regressivo é calculado <b>por aporte</b>. LCI, LCA, CRI/CRA e debêntures incentivadas são isentos para pessoa física.</p>
          <p>É uma estimativa: CDI, Selic e IPCA são mantidos constantes e podem divergir do real.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Estimativa para pessoa física. Os índices ficam constantes, a menos que você ative o cenário futuro. Não é recomendação de investimento.
      </p>

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <Card data-tutorial="sim-form">
          <h2 className="text-[15px] font-semibold text-white mb-3">Investimento</h2>
          <div className="space-y-3">
            <Field label="Tipo de aporte">
              <Segmented value={form.periodico ? 'P' : 'U'}
                opcoes={[{ value: 'U', label: 'Único' }, { value: 'P', label: 'Periódico (mensal)' }]}
                onChange={(v) => setForm({ ...form, periodico: v === 'P' })} />
            </Field>
            <Field label={form.periodico ? 'Valor inicial (opcional)' : 'Valor investido'}>
              <InputMoeda value={form.valorInicial} onChange={(v) => setForm({ ...form, valorInicial: v })} placeholder="R$ 0,00" />
            </Field>
            {form.periodico && (
              <>
                <Field label="Aporte mensal">
                  <InputMoeda value={form.aporteMensal} onChange={(v) => setForm({ ...form, aporteMensal: v })} placeholder="R$ 0,00" />
                </Field>
                <Field label="Aporte feito no…">
                  <Segmented value={form.aporteNoInicio ? 'I' : 'F'}
                    opcoes={[{ value: 'I', label: 'Início do mês' }, { value: 'F', label: 'Fim do mês' }]}
                    onChange={(v) => setForm({ ...form, aporteNoInicio: v === 'I' })} />
                </Field>
              </>
            )}
            <Field label="Prazo">
              <div className="flex gap-2">
                <Input type="number" min={1} value={form.prazo || ''} className="flex-1"
                  onChange={(e) => setForm({ ...form, prazo: num(e.target.value) })} />
                <div className="w-60">
                  <Segmented value={form.prazoUnidade}
                    opcoes={[{ value: 'D', label: 'Dias' }, { value: 'M', label: 'Meses' }, { value: 'A', label: 'Anos' }]}
                    onChange={(v) => setForm({ ...form, prazoUnidade: v as UnidadePrazo, prazo: converterPrazo(form.prazo, form.prazoUnidade, v as UnidadePrazo) })} />
                </div>
              </div>
              <p className="text-[12.5px] mt-1.5" style={{ color: MUTED }} data-testid="sim-prazo-extenso">{prazoPorExtenso}</p>
              {prazoAbaixoDoMinimo && (
                <p className="text-[12.5px] mt-1" style={{ color: '#f0b429' }}>
                  Prazo mínimo de 30 dias (abaixo disso incide IOF, que não é calculado); a simulação usa 30 dias.
                </p>
              )}
            </Field>
            <Field label="Produto">
              <SelectDark value={form.escolhido} onChange={(e) => setForm({ ...form, escolhido: e.target.value as ProdutoId })}>
                {PRODUTOS_PADRAO.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </SelectDark>
            </Field>
            {prodEsc.base !== 'POUPANCA' && (
              <Field label={`Taxa (${UNIDADE_TAXA[prodEsc.base]})`}>
                <Input type="number" step="0.01" value={prodEsc.taxa}
                  onChange={(e) => setTaxas({ ...taxas, [prodEsc.id]: num(e.target.value) })} />
              </Field>
            )}
          </div>
        </Card>

        <Card data-tutorial="sim-premissas">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[15px] font-semibold text-white">Premissas de mercado</h2>
            <button className="flex items-center gap-1 text-[13px] text-white/60 hover:text-white"
              onClick={s.resetarPremissas} title="Voltar aos valores atuais do BCB">
              <RotateCcw size={13} /> Usar atuais
            </button>
          </div>
          <p className="text-[12.5px] mb-3" style={{ color: MUTED }}>
            Já vêm preenchidas com o CDI, a Selic e o IPCA (12 meses) atuais; edite para simular outro cenário.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {([['cdiAA', 'CDI (% a.a.)'], ['selicAA', 'Selic (% a.a.)'], ['ipcaAA', 'IPCA (% a.a.)'], ['trAA', 'TR (% a.a.)']] as const).map(([k, rot]) => (
              <Field key={k} label={rot}>
                <Input type="number" step="0.01" value={Number(premissas[k].toFixed(2))}
                  onChange={(e) => setPremEdit({ ...premEdit, [k]: num(e.target.value) })} />
              </Field>
            ))}
          </div>
          <p className="text-[12.5px] mt-3" style={{ color: MUTED }}>
            Poupança: {premissas.selicAA > 8.5 ? '0,5% a.m. + TR (Selic acima de 8,5%)' : '70% da Selic + TR (Selic até 8,5%)'}.
            Tesouro: inclui custódia B3 de 0,20% a.a.
          </p>
          <div className="mt-4 border-t border-white/10 pt-3" data-tutorial="sim-cenario">
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox" checked={s.cenarioAtivo} onChange={(e) => s.setCenarioAtivo(e.target.checked)}
                className="mt-1 accent-[#00c896]" />
              <span className="text-[14px] text-white">
                Simular cenário futuro
                <span className="block text-[12.5px]" style={{ color: MUTED }}>
                  Selic e inflação mudando ao longo dos anos (o CDI acompanha a Selic).
                </span>
              </span>
            </label>
            {s.cenarioAtivo && (
              <div className="mt-3">
                <p className="text-[12.5px] mb-2" style={{ color: MUTED }}>
                  O ano 1 usa os valores acima. A partir do ano 2, informe a Selic e o IPCA esperados; anos sem alteração repetem o anterior.
                </p>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {([['QUEDA', 'Juros em queda'], ['ALTA', 'Juros em alta'], ['LIMPAR', 'Limpar']] as const).map(([id, rot]) => (
                    <button key={id} onClick={() => s.aplicarPreset(id)}
                      className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white">
                      {rot}
                    </button>
                  ))}
                </div>
                {s.anosCenario.length === 0 ? (
                  <p className="text-[12.5px]" style={{ color: '#f0b429' }}>
                    O prazo tem 1 ano ou menos: o cenário só vale a partir do ano 2. Aumente o prazo para variar a Selic e o IPCA.
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto rounded-lg border border-white/10">
                    <table className="w-full text-[13.5px]">
                      <thead>
                        <tr className="text-left text-[11.5px] uppercase tracking-wide" style={{ color: MUTED }}>
                          <th className="py-1.5 px-2">Ano</th><th className="py-1.5 px-2">Selic (% a.a.)</th><th className="py-1.5 px-2">IPCA (% a.a.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.anosCenario.map((a) => (
                          <tr key={a.ano} className="border-t border-white/5">
                            <td className="py-1 px-2 text-white/80">{a.ano}</td>
                            {(['selic', 'ipca'] as const).map((campo) => {
                              const editada = campo === 'selic' ? a.selicEditada : a.ipcaEditada
                              return (
                                <td key={campo} className="py-1 px-2">
                                  <input type="number" step="0.25" value={Number(a[campo].toFixed(2))}
                                    aria-label={`${campo === 'selic' ? 'Selic' : 'IPCA'} do ano ${a.ano}`}
                                    onChange={(e) => s.setAnoCenario(a.ano, campo, num(e.target.value))}
                                    className="w-24 bg-[#252d42] border rounded px-2 py-1 text-white outline-none focus:border-av-green"
                                    style={{ borderColor: editada ? VERDE : 'rgba(255,255,255,0.1)' }} />
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="text-[12px] mt-2" style={{ color: MUTED }}>
                  Prefixados (CDB prefixado, Tesouro Prefixado) não mudam; pós-fixados e a poupança seguem a Selic; IPCA+ e CRI/CRA seguem o IPCA.
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {escolhido && (
        <div className="max-w-md mb-4" data-tutorial="sim-abas">
          <Segmented value={aba}
            opcoes={[{ value: 'RES', label: 'Resultado' }, { value: 'DIAS', label: 'Primeiros 30 dias (IOF)' }]}
            onChange={(v) => setAba(v as 'RES' | 'DIAS')} />
        </div>
      )}

      {escolhido && aba === 'DIAS' && (
        <RendimentoDiario produto={prodEsc} valor={entrada.valorInicial > 0 ? entrada.valorInicial : entrada.aporteMensal}
          premissas={premissas} dataInicio={dataInicio} onDataInicio={setDataInicio} />
      )}

      {escolhido && aba === 'RES' && (
        <>
          <Card className="mb-4" data-tutorial="sim-resultado">
            <h2 className="text-[15px] font-semibold text-white mb-3">
              {prodEsc.label} em {tituloPrazo}
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <Destaque titulo="Total investido" valor={formatBRL(escolhido.investido)} />
              <Destaque titulo="Saldo bruto" valor={formatBRL(escolhido.saldoBruto)} sub={`Rendimento ${formatBRL(escolhido.rendimentoBruto)}`} />
              <Destaque titulo="Imposto de renda" valor={formatBRL(escolhido.ir)} cor={escolhido.ir > 0 ? '#f87171' : MUTED}
                sub={prodEsc.isento ? 'Isento' : `Alíquota média ${pct(escolhido.aliquotaMediaIR * 100)}`} />
              <Destaque titulo="Saldo líquido" valor={formatBRL(escolhido.saldoLiquido)} cor={VERDE} />
              <Destaque titulo="Ganho líquido" valor={formatBRL(escolhido.rendimentoLiquido)} cor={VERDE} sub={`${pct(escolhido.ganhoLiquidoPct)} sobre o investido`} />
            </div>
            {s.cenarioAtivo && (
              <p className="text-[13px] mt-3" style={{ color: VERDE }}>
                Cenário futuro ativo: Selic de {premissas.selicAA.toFixed(2)}% no ano 1
                {s.anosCenario.length > 0 ? ` e ${s.anosCenario[s.anosCenario.length - 1].selic.toFixed(2)}% no ano ${s.anosCenario[s.anosCenario.length - 1].ano}` : ''}.
              </p>
            )}
            {escolhido.custodia > 0 && (
              <p className="text-[13px] mt-3" style={{ color: MUTED }}>
                Custódia B3 descontada do saldo líquido: {formatBRL(escolhido.custodia)}
                {prodEsc.custodiaIsentaAte ? ` (isento até ${formatBRL(prodEsc.custodiaIsentaAte)})` : ''}.
              </p>
            )}
            {prodEsc.isento && prodEsc.base === 'CDI_PCT' && entrada.meses < 6 && (
              <p className="text-[13px] mt-3" style={{ color: '#f0b429' }}>
                Atenção: LCI e LCA costumam ter carência mínima (90 dias ou mais) e liquidez só no vencimento — confirme com o emissor se o prazo escolhido existe.
              </p>
            )}
            {equivalente && <p className="text-[13px] mt-3" style={{ color: MUTED }}>{equivalente}</p>}
          </Card>

          <Card className="mb-4" data-tutorial="sim-comparativo">
            <h2 className="text-[15px] font-semibold text-white mb-1">Comparativo com os outros produtos</h2>
            <p className="text-[12.5px] mb-3" style={{ color: MUTED }}>
              Mesmo valor, aportes e prazo. As taxas dos demais produtos são referências — edite para refletir as ofertas reais.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                    <th className="py-2 pr-3">Produto</th>
                    <th className="py-2 pr-3">Taxa</th>
                    <th className="py-2 pr-3 text-right">Saldo bruto</th>
                    <th className="py-2 pr-3 text-right">IR</th>
                    <th className="py-2 pr-3 text-right">Saldo líquido</th>
                    <th className="py-2 text-right">Dif. vs {prodEsc.label}</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const p = l.produto
                    return (
                      <tr key={p.id} className="border-t border-white/5"
                        style={l.escolhido ? { background: 'rgba(0,200,150,0.08)' } : undefined}>
                        <td className="py-2 pr-3 font-medium text-white">
                          {p.label}{p.isento && <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-white/10" style={{ color: MUTED }}>isento</span>}
                        </td>
                        <td className="py-2 pr-3">
                          {p.base === 'POUPANCA' ? <span style={{ color: MUTED }}>—</span> : (
                            <span className="inline-flex items-center gap-1.5">
                              <input type="number" step="0.01" value={p.taxa} aria-label={`Taxa ${p.label}`}
                                onChange={(e) => setTaxas({ ...taxas, [p.id]: num(e.target.value) })}
                                className="w-20 bg-[#252d42] border border-white/10 rounded px-2 py-1 text-[14px] text-white outline-none focus:border-av-green" />
                              <span className="text-[12px]" style={{ color: MUTED }}>{UNIDADE_TAXA[p.base]}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">{formatBRL(l.saldoBruto)}</td>
                        <td className="py-2 pr-3 text-right" style={{ color: l.ir > 0 ? '#f87171' : MUTED }}>{formatBRL(l.ir)}</td>
                        <td className="py-2 pr-3 text-right font-semibold" style={{ color: VERDE }}>{formatBRL(l.saldoLiquido)}</td>
                        <td className="py-2 text-right" style={{ color: l.escolhido ? MUTED : l.difLiquidoVsEscolhido >= 0 ? VERDE : '#f87171' }}>
                          {l.escolhido ? '—' : `${l.difLiquidoVsEscolhido >= 0 ? '+' : ''}${formatBRL(l.difLiquidoVsEscolhido)}`}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {grafico && (
            <Card className="mb-4" data-tutorial="sim-grafico">
              <h2 className="text-[15px] font-semibold text-white mb-1">Evolução do saldo líquido</h2>
              <p className="text-[12.5px] mb-3" style={{ color: MUTED }}>
                Valor líquido de IR se resgatasse em cada mês. Mostra o produto escolhido e os 3 melhores.
              </p>
              <div style={{ height: 280 }}><Line data={grafico} options={opcoes} /></div>
            </Card>
          )}

          {escolhido && (
            <Card className="mb-4" data-tutorial="sim-tabela">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-white">Evolução mês a mês — {prodEsc.label}</h2>
                  <p className="text-[12.5px]" style={{ color: MUTED }}>
                    Total bruto, desconto (IR e custódia) e total líquido se resgatasse em cada data.
                  </p>
                </div>
                <div className="flex items-end gap-3">
                  <Field label="Data da aplicação">
                    <Input type="date" value={dataInicio} aria-label="Data da aplicação"
                      onChange={(e) => e.target.value && setDataInicio(e.target.value)} />
                  </Field>
                </div>
              </div>
              <div className="max-h-96 overflow-auto rounded-lg border border-white/10">
                <table className="w-full text-[14px]" data-testid="sim-tabela-evolucao">
                  <thead className="sticky top-0 bg-[#1a1f2e]">
                    <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                      <th className="py-2 px-3">Data</th>
                      <th className="py-2 px-3 text-right">Valor aplicado</th>
                      <th className="py-2 px-3 text-right">Rendimento bruto</th>
                      <th className="py-2 px-3 text-right">Total bruto</th>
                      <th className="py-2 px-3 text-right">Diferença (IR/custódia)</th>
                      <th className="py-2 px-3 text-right">Total líquido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {escolhido.evolucao.map((pt) => {
                      const rend = pt.bruto - pt.investido
                      const desc = pt.bruto - pt.liquido
                      return (
                        <tr key={pt.mes} className="border-t border-white/5">
                          <td className="py-1.5 px-3 text-white/80">{dataEm(dataInicio, pt.mes, Math.round(pt.mes * 365 / 12))}</td>
                          <td className="py-1.5 px-3 text-right">{formatBRL(pt.investido)}</td>
                          <td className="py-1.5 px-3 text-right" style={{ color: rend > 0 ? VERDE : MUTED }}>{formatBRL(rend)}</td>
                          <td className="py-1.5 px-3 text-right">{formatBRL(pt.bruto)}</td>
                          <td className="py-1.5 px-3 text-right" style={{ color: desc > 0.004 ? '#f87171' : MUTED }}>{desc > 0.004 ? '-' : ''}{formatBRL(desc)}</td>
                          <td className="py-1.5 px-3 text-right font-semibold text-white">{formatBRL(pt.liquido)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {!escolhido && (
        <Card><p className="text-[14px]" style={{ color: MUTED }}>Informe um valor para simular.</p></Card>
      )}

      <TutorialTour pageKey="investimentos-simulador-v1" passos={TUTORIAL_INVESTIMENTOS_SIMULADOR} />
    </div>
  )
}
