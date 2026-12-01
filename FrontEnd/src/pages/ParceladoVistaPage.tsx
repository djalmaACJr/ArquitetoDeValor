// À vista × parcelado com custo de oportunidade: o dinheiro que não sai agora fica aplicado rendendo.
// Cálculo puro em lib/comparadorDecisao.ts (nada é salvo nem enviado).
import { useMemo, useState } from 'react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_PARCELADO } from '../lib/iconesCalculadoras'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { Card, Destaque } from '../components/ui/CardsCalculadora'
import { MUTED, VERDE, AMBAR, VERMELHO, num, pct } from '../lib/formatCalculadora'
import { Input, InputMoeda, Segmented, Field } from '../components/ui/shared'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL } from '../lib/utils'
import { compararParcelado } from '../lib/comparadorDecisao'

export default function ParceladoVistaPage() {
  const [precoVista, setPrecoVista] = useState<number | null>(10000)
  const [entrada, setEntrada] = useState<number | null>(0)
  const [parcelas, setParcelas] = useState(10)
  const [valorParcela, setValorParcela] = useState<number | null>(1100)
  const [primeiraNoAto, setPrimeiraNoAto] = useState(false)
  const [rendimentoAA, setRendimentoAA] = useState(14)
  const [irPct, setIrPct] = useState(15)
  const [abrirTabela, setAbrirTabela] = useState(false)

  const r = useMemo(() => compararParcelado({
    precoVista: precoVista ?? 0, entrada: entrada ?? 0, parcelas, valorParcela: valorParcela ?? 0,
    primeiraNoAto, rendimentoAA, irPct,
  }), [precoVista, entrada, parcelas, valorParcela, primeiraNoAto, rendimentoAA, irPct])

  const vant = Math.round(r.vantagemValorPresente * 100) / 100
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · À vista x parcelado',
    descricao: 'Compara pagar à vista com parcelar deixando o dinheiro aplicado (custo de oportunidade)',
    dados: {
      preco_vista: precoVista, entrada, parcelas, valor_parcela: valorParcela, rendimento_aa: rendimentoAA, ir_pct: irPct,
      vencedor: r.vencedor, vantagem_valor_presente: vant,
      taxa_embutida_am: r.taxaEmbutidaAM == null ? null : Math.round(r.taxaEmbutidaAM * 100) / 100,
    },
  }), [precoVista, entrada, parcelas, valorParcela, rendimentoAA, irPct, r.vencedor, vant, r.taxaEmbutidaAM]))

  const erroDados = r.erro
    ? (entrada != null && precoVista != null && entrada > precoVista
        ? 'A entrada não pode ser maior que o preço à vista.'
        : 'Informe o preço à vista e ao menos 1 parcela.')
    : null

  const veredito = r.vencedor === 'PARCELADO'
    ? { txt: 'Parcelar compensa', cor: VERDE }
    : r.vencedor === 'VISTA' ? { txt: 'Pagar à vista compensa', cor: AMBAR } : { txt: 'Empate', cor: '#e8eaf0' }

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_PARCELADO size={20} className="text-av-green" aria-hidden="true" />À vista × parcelado</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Se você paga <b>à vista</b>, o dinheiro sai agora. Se <b>parcela</b>, a parte que não saiu fica aplicada rendendo, e as parcelas são pagas com ela.</p>
          <p>Comparamos os dois caminhos em <b>valor presente</b> (tudo trazido para hoje à taxa líquida da sua aplicação). Se o rendimento for maior que os juros embutidos no parcelamento, parcelar compensa.</p>
          <p>O IR é aplicado como alíquota única sobre o rendimento (simplificação). Valores nominais, sem inflação explícita.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Leva em conta o custo de oportunidade: o dinheiro que fica na sua mão rende enquanto você paga as parcelas. Não é recomendação financeira.
      </p>

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <Card>
          <h2 className="text-[15px] font-semibold text-white mb-3">A compra</h2>
          <div className="space-y-3">
            <Field label="Preço à vista">
              <InputMoeda value={precoVista} onChange={setPrecoVista} placeholder="R$ 0,00" aria-label="Preço à vista" />
            </Field>
            <Field label="Entrada no parcelado (opcional)">
              <InputMoeda value={entrada} onChange={setEntrada} placeholder="R$ 0,00" aria-label="Entrada" />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Nº de parcelas">
                <Input type="number" min={1} value={parcelas || ''} onChange={(e) => setParcelas(Math.floor(num(e.target.value)))} aria-label="Número de parcelas" />
              </Field>
              <Field label="Valor da parcela">
                <InputMoeda value={valorParcela} onChange={setValorParcela} placeholder="R$ 0,00" aria-label="Valor da parcela" />
              </Field>
            </div>
            <Field label="1ª parcela">
              <Segmented value={primeiraNoAto ? 'A' : 'M'}
                opcoes={[{ value: 'M', label: 'Em 30 dias' }, { value: 'A', label: 'No ato' }]}
                onChange={(v) => setPrimeiraNoAto(v === 'A')} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Rendimento (% a.a. bruto)">
                <Input type="number" step="0.01" value={rendimentoAA} onChange={(e) => setRendimentoAA(num(e.target.value))} aria-label="Rendimento ao ano" />
              </Field>
              <Field label="IR sobre o rendimento (%)">
                <Input type="number" step="0.5" min={0} max={100} value={irPct} onChange={(e) => setIrPct(num(e.target.value))} aria-label="IR sobre rendimento" />
              </Field>
            </div>
            <p className="text-[12.5px]" style={{ color: MUTED }}>
              Use o rendimento de uma aplicação que você realmente teria (ex.: CDB/Tesouro). Para isento (LCI/LCA), coloque IR 0.
            </p>
          </div>
        </Card>

        <Card data-testid="parcelado-resultado">
          <h2 className="text-[15px] font-semibold text-white mb-3">Resultado</h2>
          {erroDados && <p className="text-[14px]" style={{ color: AMBAR }}>{erroDados}</p>}
          {!erroDados && (
            <>
              <p className="text-[18px] font-bold mb-3" style={{ color: veredito.cor }} data-testid="parcelado-veredito">
                {veredito.txt}{r.vencedor !== 'EMPATE' && <> — vantagem de {formatBRL(Math.abs(r.vantagemValorPresente))} em valor de hoje</>}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Destaque titulo="Total parcelado" valor={formatBRL(r.totalParcelado)}
                  sub={r.jurosPagos >= 0 ? `${formatBRL(r.jurosPagos)} acima do à vista` : `${formatBRL(-r.jurosPagos)} abaixo do à vista`} />
                <Destaque titulo="Parcelado em valor de hoje" valor={formatBRL(r.valorPresenteParcelado)}
                  sub={`vs ${formatBRL(precoVista ?? 0)} à vista`} />
                <Destaque titulo="Juros embutidos" valor={r.taxaEmbutidaAM == null ? '—' : `${pct(r.taxaEmbutidaAM)} a.m.`}
                  sub={r.taxaEmbutidaAA == null ? undefined : `${pct(r.taxaEmbutidaAA)} a.a.`} data-testid="parcelado-taxa-embutida" />
                <Destaque titulo="Rendimento de equilíbrio" valor={r.rendimentoEquilibrioAA == null ? '—' : `${pct(r.rendimentoEquilibrioAA)} a.a.`}
                  sub="bruto; acima disso parcelar compensa" />
                <Destaque titulo="Sobra após a última parcela" valor={formatBRL(r.saldoFinal)} cor={r.saldoFinal >= 0 ? VERDE : VERMELHO}
                  sub="dinheiro aplicado que sobra (ou falta) no fim" data-testid="parcelado-saldo-final" />
                <Destaque titulo="Você aplica hoje" valor={formatBRL(r.valorAplicado)} sub="preço à vista − entrada" />
              </div>
              {r.faltouDinheiro && (
                <p className="text-[13px] mt-3" style={{ color: AMBAR }}>
                  O valor aplicado acaba antes da última parcela: nessa fase você teria de complementar com outro dinheiro (o cálculo considera esse complemento ao mesmo rendimento).
                </p>
              )}
            </>
          )}
        </Card>
      </div>

      {!erroDados && r.linhas.length > 0 && (
        <Card className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Mês a mês</h2>
              <p className="text-[12.5px]" style={{ color: MUTED }}>Como o dinheiro aplicado rende e paga as parcelas.</p>
            </div>
            <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              onClick={() => setAbrirTabela((v) => !v)}>{abrirTabela ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {abrirTabela && (
            <div className="max-h-[28rem] overflow-auto rounded-lg border border-white/10">
              <table className="w-full text-[14px]">
                <thead className="sticky top-0 bg-[#1a1f2e]">
                  <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                    <th className="py-2 px-3">Mês</th><th className="py-2 px-3 text-right">Rendimento</th>
                    <th className="py-2 px-3 text-right">Parcela paga</th><th className="py-2 px-3 text-right">Saldo aplicado</th>
                  </tr>
                </thead>
                <tbody>
                  {r.linhas.map((l) => (
                    <tr key={l.mes} className="border-t border-white/5">
                      <td className="py-1.5 px-3 text-white/80">{l.mes === 0 ? 'Hoje' : l.mes}</td>
                      <td className="py-1.5 px-3 text-right">{formatBRL(l.rendimento)}</td>
                      <td className="py-1.5 px-3 text-right">{l.pagamento ? formatBRL(l.pagamento) : '—'}</td>
                      <td className="py-1.5 px-3 text-right font-semibold" style={{ color: l.saldo < 0 ? VERMELHO : '#fff' }}>{formatBRL(l.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      <p className="text-[12.5px]" style={{ color: MUTED }}>
        Estimativa informativa. Considere também fatores que não entram na conta: desconto à vista negociável, risco de não conseguir o rendimento, disciplina de aplicar o dinheiro e a inflação do período.
      </p>
    </div>
  )
}
