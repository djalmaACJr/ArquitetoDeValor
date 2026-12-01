// Calculadora financeira (estilo HP-12C): informe quatro entre PV, PMT, FV, n e taxa e calcule o quinto.
// Cálculo puro em lib/calculadoraFinanceira.ts (nada é salvo nem enviado).
import { useMemo, useState } from 'react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_FINANCEIRA } from '../lib/iconesCalculadoras'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { Card, Destaque } from '../components/ui/CardsCalculadora'
import { Input, Segmented, Field } from '../components/ui/shared'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL } from '../lib/utils'
import { MUTED, VERDE, AMBAR, VERMELHO, num, pct } from '../lib/formatCalculadora'
import { resolverFinanceira, evolucaoFinanceira, type Incognita } from '../lib/calculadoraFinanceira'

const ROTULOS: Record<Incognita, string> = {
  FV: 'Valor futuro (FV)', PV: 'Valor presente (PV)', PMT: 'Parcela (PMT)', N: 'Nº de períodos (n)', I: 'Taxa (i)',
}
const nf = (v: number, casas = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

export default function CalculadoraFinanceiraPage() {
  const [calcular, setCalcular] = useState<Incognita>('FV')
  const [pv, setPv] = useState('-1000')
  const [pmt, setPmt] = useState('-200')
  const [fv, setFv] = useState('0')
  const [n, setN] = useState('24')
  const [taxa, setTaxa] = useState('1')
  const [periodo, setPeriodo] = useState<'M' | 'A'>('M')
  const [inicio, setInicio] = useState(false)
  const [abrirTabela, setAbrirTabela] = useState(false)

  const r = useMemo(() => resolverFinanceira(calcular, {
    pv: num(pv), pmt: num(pmt), fv: num(fv), n: num(n), taxaPct: num(taxa), inicio,
  }), [calcular, pv, pmt, fv, n, taxa, inicio])

  const linhas = useMemo(() => (r.erro ? [] : evolucaoFinanceira(r.entrada)), [r])
  const unidade = periodo === 'M' ? 'mês' : 'ano'
  const unidadePl = periodo === 'M' ? 'meses' : 'anos'

  const fmtValor = (k: Incognita): string => {
    const v = k === 'PV' ? r.entrada.pv : k === 'PMT' ? r.entrada.pmt : k === 'FV' ? r.entrada.fv : k === 'N' ? r.entrada.n : r.entrada.taxaPct
    return k === 'I' ? `${nf(v, 4)}% a.${periodo === 'M' ? 'm' : 'a'}.` : k === 'N' ? `${nf(v, 2)} ${unidadePl}` : formatBRL(v)
  }

  const taxaPct = r.entrada.taxaPct
  const equivalente = periodo === 'M'
    ? `${pct((Math.pow(1 + taxaPct / 100, 12) - 1) * 100)} a.a. equivalente`
    : `${pct((Math.pow(1 + taxaPct / 100, 1 / 12) - 1) * 100)} a.m. equivalente`

  const { pv: pvr, pmt: pmtr, fv: fvr, n: nr } = r.entrada
  const totalPmt = pmtr * Math.floor(nr)
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · Financeira',
    descricao: 'Calculadora financeira (PV, PMT, FV, n, taxa) — resolve a incógnita escolhida',
    dados: { calcular, pv: pvr, pmt: pmtr, fv: fvr, n: nr, taxa_pct: taxaPct, pagamento_no_inicio: inicio, periodo, erro: r.erro ?? null },
  }), [calcular, pvr, pmtr, fvr, nr, taxaPct, inicio, periodo, r.erro]))

  const campo = (k: Incognita, rotulo: string, valor: string, set: (v: string) => void, dica?: string, passo = '0.01') => {
    const alvo = calcular === k
    return (
      <Field label={rotulo}>
        <div className="flex gap-2 items-center">
          <Input type="number" step={passo} value={alvo ? (r.erro ? '' : String(Number(r.valor.toFixed(k === 'I' ? 6 : 4)))) : valor}
            disabled={alvo} onChange={(e) => set(e.target.value)} aria-label={rotulo}
            placeholder={alvo ? 'calculado' : undefined} className="flex-1" />
          <button className={`px-2.5 py-1.5 rounded-md text-[12.5px] whitespace-nowrap ${alvo ? 'bg-av-green/20 text-av-green' : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white'}`}
            onClick={() => setCalcular(k)} aria-pressed={alvo}>{alvo ? 'Calculando' : 'Calcular'}</button>
        </div>
        {dica && <p className="text-[12px]" style={{ color: MUTED }}>{dica}</p>}
      </Field>
    )
  }

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_FINANCEIRA size={20} className="text-av-green" aria-hidden="true" />Calculadora financeira</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Preencha quatro dos cinco campos e escolha <b>Calcular</b> no que falta: valor presente (PV), parcela (PMT), valor futuro (FV), número de períodos (n) ou taxa (i).</p>
          <p><b>Sinais:</b> dinheiro que <b>sai</b> do seu bolso é negativo; o que <b>entra</b> é positivo. Ex.: aplicar R$ 1.000 hoje e mais R$ 200 por mês → PV e PMT negativos, e o FV calculado vem positivo.</p>
          <p>A taxa é <b>por período</b> (mês ou ano, conforme escolhido) e os juros são compostos. Sem IR, taxas ou inflação.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Serve para juros compostos, aplicações com aportes, financiamentos (tabela Price), tempo para atingir uma meta e taxa efetiva de um parcelamento. Não é recomendação financeira.
      </p>

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <Card>
          <h2 className="text-[15px] font-semibold text-white mb-3">Dados</h2>
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Período">
                <Segmented value={periodo} opcoes={[{ value: 'M', label: 'Mensal' }, { value: 'A', label: 'Anual' }]}
                  onChange={(v) => setPeriodo(v as 'M' | 'A')} />
              </Field>
              <Field label="Parcelas pagas no…">
                <Segmented value={inicio ? 'I' : 'F'} opcoes={[{ value: 'F', label: 'Fim' }, { value: 'I', label: 'Início' }]}
                  onChange={(v) => setInicio(v === 'I')} />
              </Field>
            </div>
            {campo('PV', 'Valor presente (PV)', pv, setPv, 'Valor de hoje: o que você aplica (−) ou o que recebe emprestado (+).')}
            {campo('PMT', 'Parcela por período (PMT)', pmt, setPmt, 'Aporte periódico (−) ou parcela que você recebe (+). Use 0 se não houver.')}
            {campo('FV', 'Valor futuro (FV)', fv, setFv, 'Valor no fim: o que você resgata (+) ou o saldo que ainda deve (−).')}
            {campo('N', `Nº de períodos (n, em ${unidadePl})`, n, setN, undefined, '1')}
            {campo('I', `Taxa (% ao ${unidade})`, taxa, setTaxa, `${equivalente}.`, '0.01')}
          </div>
        </Card>

        <Card data-testid="financeira-resultado" className="self-start">
          <h2 className="text-[15px] font-semibold text-white mb-3">Resultado</h2>
          {r.erro === 'DADOS_INVALIDOS' && <p className="text-[14px]" style={{ color: AMBAR }}>Confira os dados: períodos e taxa precisam ser válidos (taxa maior que −100%, n positivo).</p>}
          {r.erro === 'SEM_SOLUCAO' && (
            <p className="text-[14px]" style={{ color: AMBAR }}>
              Não há solução com esses valores. Revise os sinais: dinheiro que sai deve ser negativo e o que entra, positivo (ex.: PV e PMT negativos com FV positivo).
            </p>
          )}
          {!r.erro && (
            <>
              <div className="rounded-lg bg-[#252d42] px-3 py-3 mb-3">
                <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>{ROTULOS[calcular]}</p>
                <p className="text-[26px] font-bold" style={{ color: VERDE }} data-testid="financeira-valor">{fmtValor(calcular)}</p>
                {calcular === 'N' && periodo === 'M' && r.valor >= 12 && (() => {
                  const total = Math.round(r.valor), a = Math.floor(total / 12), m = total % 12
                  return <p className="text-[12.5px]" style={{ color: MUTED }}>≈ {a} {a === 1 ? 'ano' : 'anos'}{m > 0 ? ` e ${m} ${m === 1 ? 'mês' : 'meses'}` : ''}</p>
                })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Destaque titulo="Valor presente (PV)" valor={formatBRL(pvr)} cor={pvr < 0 ? VERMELHO : undefined} />
                <Destaque titulo="Parcela (PMT)" valor={formatBRL(pmtr)} cor={pmtr < 0 ? VERMELHO : undefined}
                  sub={Math.floor(nr) > 0 && pmtr !== 0 ? `total ${formatBRL(totalPmt)} em ${Math.floor(nr)} ${unidadePl}` : undefined} />
                <Destaque titulo="Valor futuro (FV)" valor={formatBRL(fvr)} cor={fvr < 0 ? VERMELHO : undefined} />
                <Destaque titulo="Prazo e taxa" valor={`${nf(nr, Number.isInteger(nr) ? 0 : 2)} ${unidadePl}`} sub={`${nf(taxaPct, 4)}% ao ${unidade} · ${equivalente}`} />
              </div>
            </>
          )}
        </Card>
      </div>

      {linhas.length > 0 && (
        <Card className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-[15px] font-semibold text-white">Período a período</h2>
              <p className="text-[12.5px]" style={{ color: MUTED }}>
                Juros e saldo acumulado a cada {unidade}{!Number.isInteger(nr) ? ' (só os períodos inteiros)' : ''}. Saldo no sinal do PV: negativo é dinheiro aplicado, positivo é dívida.
              </p>
            </div>
            <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              onClick={() => setAbrirTabela((v) => !v)}>{abrirTabela ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {abrirTabela && (
            <div className="max-h-[28rem] overflow-auto rounded-lg border border-white/10">
              <table className="w-full text-[14px]" data-testid="financeira-tabela">
                <thead className="sticky top-0 bg-[#1a1f2e]">
                  <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                    <th className="py-2 px-3">Período</th><th className="py-2 px-3 text-right">Juros</th>
                    <th className="py-2 px-3 text-right">Parcela</th><th className="py-2 px-3 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.periodo} className="border-t border-white/5">
                      <td className="py-1.5 px-3 text-white/80">{l.periodo}</td>
                      <td className="py-1.5 px-3 text-right">{formatBRL(l.juros)}</td>
                      <td className="py-1.5 px-3 text-right">{l.pagamento ? formatBRL(l.pagamento) : '—'}</td>
                      <td className="py-1.5 px-3 text-right font-semibold text-white">{formatBRL(l.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      <p className="text-[12.5px]" style={{ color: MUTED }}>Estimativa informativa com taxa constante e juros compostos.</p>
    </div>
  )
}
