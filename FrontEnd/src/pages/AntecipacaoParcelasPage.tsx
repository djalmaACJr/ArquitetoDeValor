// Antecipação de parcelas: quanto se economiza ao pagar parcelas antes do vencimento (desconto dos juros
// proporcionais) e se compensa frente a deixar o dinheiro aplicado. Cálculo puro em lib/antecipacaoParcelas.ts.
import { useMemo, useState } from 'react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_ANTECIPACAO } from '../lib/iconesCalculadoras'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { Card, Destaque } from '../components/ui/CardsCalculadora'
import { Input, InputMoeda, Segmented, Field } from '../components/ui/shared'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL } from '../lib/utils'
import { MUTED, VERDE, AMBAR, num, pct } from '../lib/formatCalculadora'
import { antecipar, type QuaisParcelas } from '../lib/antecipacaoParcelas'
import { resolverFinanceira } from '../lib/calculadoraFinanceira'

export default function AntecipacaoParcelasPage() {
  const [parcela, setParcela] = useState<number | null>(1500)
  const [restantes, setRestantes] = useState(36)
  const [origemTaxa, setOrigemTaxa] = useState<'TAXA' | 'FINANCIADO'>('TAXA')
  const [taxa, setTaxa] = useState(1.8)
  const [financiado, setFinanciado] = useState<number | null>(40000)
  const [totalParcelas, setTotalParcelas] = useState(48)
  const [quantidade, setQuantidade] = useState(12)
  const [quais, setQuais] = useState<QuaisParcelas>('ULTIMAS')
  const [mesesAteProxima, setMesesAteProxima] = useState(1)
  const [comparar, setComparar] = useState(true)
  const [rendimentoAA, setRendimentoAA] = useState(14)
  const [irPct, setIrPct] = useState(15)
  const [abrirTabela, setAbrirTabela] = useState(false)

  // Taxa do contrato: informada ou deduzida do valor financiado, nº de parcelas e valor da parcela.
  const taxaDeduzida = useMemo(() => {
    if (origemTaxa !== 'FINANCIADO' || !financiado || !parcela || totalParcelas < 1) return null
    const s = resolverFinanceira('I', { pv: financiado, pmt: -parcela, fv: 0, n: totalParcelas, taxaPct: 0, inicio: false })
    return s.erro ? null : s.valor
  }, [origemTaxa, financiado, parcela, totalParcelas])
  const taxaUsada = origemTaxa === 'TAXA' ? taxa : (taxaDeduzida ?? 0)

  const r = useMemo(() => antecipar({
    parcela: parcela ?? 0, restantes, taxaMensalPct: taxaUsada, quantidade, quais, mesesAteProxima,
    rendimentoAA: comparar ? rendimentoAA : 0, irPct,
  }), [parcela, restantes, taxaUsada, quantidade, quais, mesesAteProxima, comparar, rendimentoAA, irPct])

  const eco = Math.round(r.economia * 100) / 100
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · Antecipação de parcelas',
    descricao: 'Quanto se economiza ao antecipar parcelas de um financiamento',
    dados: { parcela, restantes, taxa_mensal_pct: Math.round(taxaUsada * 1000) / 1000, quantidade, quais, economia: eco, compensa_vs_aplicar: r.compensaAntecipar },
  }), [parcela, restantes, taxaUsada, quantidade, quais, eco, r.compensaAntecipar]))

  const erro = r.erro
    ? (quantidade > restantes ? 'Você não pode antecipar mais parcelas do que as que faltam.'
      : origemTaxa === 'FINANCIADO' && taxaDeduzida == null ? 'Não foi possível deduzir a taxa: confira o valor financiado, o nº de parcelas e a parcela.'
      : 'Informe a parcela, as parcelas restantes e a quantidade a antecipar.')
    : null

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_ANTECIPACAO size={20} className="text-av-green" aria-hidden="true" />Antecipar parcelas</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Ao pagar uma parcela <b>antes do vencimento</b>, você tem direito à <b>redução proporcional dos juros</b> (CDC, art. 52, §2º). A parcela vale hoje o seu valor descontado pela taxa do contrato, pelos meses que faltavam.</p>
          <p>Antecipar as <b>últimas</b> parcelas economiza mais (têm mais juros embutidos). As <b>próximas</b> aliviam o fluxo, mas economizam menos.</p>
          <p>Também comparamos com <b>deixar o dinheiro aplicado</b>: antecipar só compensa se os juros do contrato forem maiores que o rendimento líquido.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Estimativa: o credor pode usar outro critério de desconto e cobrar tarifas. Peça a proposta de quitação antecipada para o valor oficial.
      </p>

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <div className="space-y-4">
          <Card>
            <h2 className="text-[15px] font-semibold text-white mb-3">O financiamento</h2>
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Valor da parcela">
                  <InputMoeda value={parcela} onChange={setParcela} placeholder="R$ 0,00" aria-label="Valor da parcela" />
                </Field>
                <Field label="Parcelas que faltam">
                  <Input type="number" min={1} value={restantes || ''} onChange={(e) => setRestantes(Math.floor(num(e.target.value)))} aria-label="Parcelas que faltam" />
                </Field>
              </div>
              <Field label="Meses até a próxima parcela">
                <Input type="number" min={0} value={mesesAteProxima} onChange={(e) => setMesesAteProxima(Math.max(0, num(e.target.value)))} aria-label="Meses até a próxima parcela" />
              </Field>
              <Field label="Juros do contrato">
                <Segmented value={origemTaxa} opcoes={[{ value: 'TAXA', label: 'Sei a taxa' }, { value: 'FINANCIADO', label: 'Calcular pela parcela' }]}
                  onChange={(v) => setOrigemTaxa(v as 'TAXA' | 'FINANCIADO')} />
              </Field>
              {origemTaxa === 'TAXA' ? (
                <Field label="Taxa (% ao mês)">
                  <Input type="number" step="0.01" min={0} value={taxa} onChange={(e) => setTaxa(num(e.target.value))} aria-label="Taxa ao mês" />
                </Field>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Valor financiado (original)">
                    <InputMoeda value={financiado} onChange={setFinanciado} placeholder="R$ 0,00" aria-label="Valor financiado" />
                  </Field>
                  <Field label="Nº total de parcelas">
                    <Input type="number" min={1} value={totalParcelas || ''} onChange={(e) => setTotalParcelas(Math.floor(num(e.target.value)))} aria-label="Número total de parcelas" />
                  </Field>
                  <p className="sm:col-span-2 text-[12.5px]" style={{ color: MUTED }}>
                    Taxa deduzida: {taxaDeduzida == null ? '—' : `${pct(taxaDeduzida, 4)} ao mês`} (a que faz o valor financiado render as parcelas informadas).
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <h2 className="text-[15px] font-semibold text-white mb-3">O que antecipar</h2>
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Quantas parcelas">
                  <Input type="number" min={1} value={quantidade || ''} onChange={(e) => setQuantidade(Math.floor(num(e.target.value)))} aria-label="Quantas parcelas antecipar" />
                </Field>
                <Field label="Quais">
                  <Segmented value={quais} opcoes={[{ value: 'ULTIMAS', label: 'Últimas' }, { value: 'PROXIMAS', label: 'Próximas' }]}
                    onChange={(v) => setQuais(v as QuaisParcelas)} />
                </Field>
              </div>
              <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={() => setQuantidade(restantes)}>Quitar todas ({restantes})</button>
            </div>
          </Card>

          <Card>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="checkbox" checked={comparar} onChange={(e) => setComparar(e.target.checked)} className="mt-1 accent-[#00c896]" />
              <span className="text-[14px] text-white">
                Comparar com deixar o dinheiro aplicado
                <span className="block text-[12.5px]" style={{ color: MUTED }}>Custo de oportunidade: o que você ganharia se não usasse o dinheiro agora.</span>
              </span>
            </label>
            {comparar && (
              <div className="grid sm:grid-cols-2 gap-3 mt-3">
                <Field label="Rendimento (% a.a. bruto)">
                  <Input type="number" step="0.1" value={rendimentoAA} onChange={(e) => setRendimentoAA(num(e.target.value))} aria-label="Rendimento ao ano" />
                </Field>
                <Field label="IR sobre o rendimento (%)">
                  <Input type="number" step="0.5" min={0} max={100} value={irPct} onChange={(e) => setIrPct(num(e.target.value))} aria-label="IR sobre rendimento" />
                </Field>
              </div>
            )}
          </Card>
        </div>

        <Card data-testid="antecipacao-resultado" className="self-start">
          <h2 className="text-[15px] font-semibold text-white mb-3">Quanto você economiza</h2>
          {erro && <p className="text-[14px]" style={{ color: AMBAR }}>{erro}</p>}
          {!erro && (
            <>
              <div className="rounded-lg bg-[#252d42] px-3 py-3 mb-3">
                <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Economia nos juros</p>
                <p className="text-[26px] font-bold" style={{ color: VERDE }} data-testid="antecipacao-economia">{formatBRL(r.economia)}</p>
                <p className="text-[12.5px]" style={{ color: MUTED }}>{pct(r.economiaPct)} das parcelas antecipadas</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Destaque titulo="Valor das parcelas" valor={formatBRL(r.totalFace)} sub={`${r.linhas.length} ${r.linhas.length === 1 ? 'parcela' : 'parcelas'} (nº ${r.linhas[0].numero}${r.linhas.length > 1 ? ` a ${r.linhas[r.linhas.length - 1].numero}` : ''})`} />
                <Destaque titulo="Você paga hoje" valor={formatBRL(r.totalPagoHoje)} data-testid="antecipacao-paga-hoje" />
                <Destaque titulo="Parcelas que continuam" valor={formatBRL(r.saldoRestanteAposAntecipar)} sub={`${restantes - quantidade} ${restantes - quantidade === 1 ? 'parcela' : 'parcelas'}`} />
                <Destaque titulo="Juros do contrato" valor={`${pct(taxaUsada, 4)} a.m.`} sub={`${pct((Math.pow(1 + taxaUsada / 100, 12) - 1) * 100)} a.a.`} />
              </div>
              {r.vantagemSobreAplicar != null && (
                <div className="mt-3 rounded-lg border border-white/10 p-3" data-testid="antecipacao-comparacao">
                  <p className="text-[15px] font-bold" style={{ color: r.compensaAntecipar ? VERDE : AMBAR }}>
                    {r.compensaAntecipar ? 'Antecipar compensa mais que aplicar' : 'Deixar aplicado rende mais que antecipar'}
                    {' — '}{formatBRL(Math.abs(r.vantagemSobreAplicar))} em valor de hoje
                  </p>
                  <p className="text-[12.5px] mt-1" style={{ color: MUTED }}>
                    {r.compensaAntecipar
                      ? 'Os juros do contrato superam o rendimento líquido da sua aplicação.'
                      : 'O rendimento líquido da sua aplicação supera os juros do contrato — a menos que você precise do fluxo livre ou queira reduzir o risco.'}
                  </p>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {!erro && r.linhas.length > 0 && (
        <Card className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Parcela a parcela</h2>
              <p className="text-[12.5px]" style={{ color: MUTED }}>Quanto custa cada parcela hoje e o desconto de juros.</p>
            </div>
            <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              onClick={() => setAbrirTabela((v) => !v)}>{abrirTabela ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {abrirTabela && (
            <div className="max-h-[28rem] overflow-auto rounded-lg border border-white/10">
              <table className="w-full text-[14px]" data-testid="antecipacao-tabela">
                <thead className="sticky top-0 bg-[#1a1f2e]">
                  <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                    <th className="py-2 px-3">Parcela</th><th className="py-2 px-3 text-right">Antecipa (meses)</th>
                    <th className="py-2 px-3 text-right">Valor</th><th className="py-2 px-3 text-right">Paga hoje</th><th className="py-2 px-3 text-right">Desconto</th>
                  </tr>
                </thead>
                <tbody>
                  {r.linhas.map((l) => (
                    <tr key={l.numero} className="border-t border-white/5">
                      <td className="py-1.5 px-3 text-white/80">{l.numero}</td>
                      <td className="py-1.5 px-3 text-right">{Number.isInteger(l.meses) ? l.meses : l.meses.toFixed(1)}</td>
                      <td className="py-1.5 px-3 text-right">{formatBRL(l.valor)}</td>
                      <td className="py-1.5 px-3 text-right text-white">{formatBRL(l.valorPago)}</td>
                      <td className="py-1.5 px-3 text-right font-semibold" style={{ color: VERDE }}>{formatBRL(l.desconto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      <p className="text-[12.5px]" style={{ color: MUTED }}>
        Estimativa informativa, com taxa constante. Confirme com o credor o critério de desconto e eventuais tarifas antes de pagar.
      </p>
    </div>
  )
}
