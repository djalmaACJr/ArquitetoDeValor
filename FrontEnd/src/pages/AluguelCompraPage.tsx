// Alugar × comprar com custo de oportunidade: quem aluga mantém o dinheiro da compra aplicado rendendo.
// Cálculo puro em lib/comparadorDecisao.ts (nada é salvo nem enviado).
import { useMemo, useState } from 'react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import { ICONE_ALUGUEL } from '../lib/iconesCalculadoras'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { Card, Destaque } from '../components/ui/CardsCalculadora'
import { MUTED, VERDE, AMBAR, num, pct } from '../lib/formatCalculadora'
import { Input, InputMoeda, Segmented, Field } from '../components/ui/shared'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { formatBRL } from '../lib/utils'
import { compararAluguelCompra, type SistemaAmortizacao } from '../lib/comparadorDecisao'

function CampoPct({ label, value, onChange, step = 0.5 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <Field label={label}>
      <Input type="number" step={step} value={value} onChange={(e) => onChange(num(e.target.value))} aria-label={label} />
    </Field>
  )
}

export default function AluguelCompraPage() {
  const [valorImovel, setValorImovel] = useState<number | null>(500000)
  const [aluguelMensal, setAluguelMensal] = useState<number | null>(2500)
  const [anos, setAnos] = useState(10)
  const [valorizacaoAA, setValorizacaoAA] = useState(5)
  const [reajusteAluguelAA, setReajusteAluguelAA] = useState(4.5)
  const [custoCompraPct, setCustoCompraPct] = useState(4)
  const [custoManterAA, setCustoManterAA] = useState(1)
  const [custoVendaPct, setCustoVendaPct] = useState(6)
  const [rendimentoAA, setRendimentoAA] = useState(14)
  const [irPct, setIrPct] = useState(15)
  const [financiar, setFinanciar] = useState(false)
  const [entradaPct, setEntradaPct] = useState(20)
  const [jurosFinAA, setJurosFinAA] = useState(11.5)
  const [prazoFinAnos, setPrazoFinAnos] = useState(30)
  const [sistema, setSistema] = useState<SistemaAmortizacao>('PRICE')

  const r = useMemo(() => compararAluguelCompra({
    valorImovel: valorImovel ?? 0, aluguelMensal: aluguelMensal ?? 0, anos, valorizacaoAA, reajusteAluguelAA,
    custoCompraPct, custoManterAA, custoVendaPct, rendimentoAA, irPct, financiar, entradaPct, jurosFinAA, prazoFinAnos, sistema,
  }), [valorImovel, aluguelMensal, anos, valorizacaoAA, reajusteAluguelAA, custoCompraPct, custoManterAA, custoVendaPct,
    rendimentoAA, irPct, financiar, entradaPct, jurosFinAA, prazoFinAnos, sistema])

  const dif = Math.round(r.diferenca)
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · Alugar x comprar',
    descricao: 'Compara comprar um imóvel com alugar e aplicar o dinheiro (custo de oportunidade)',
    dados: {
      valor_imovel: valorImovel, aluguel_mensal: aluguelMensal, anos, valorizacao_aa: valorizacaoAA,
      rendimento_aa: rendimentoAA, financiar, vencedor: r.vencedor, diferenca_patrimonio: dif,
      valorizacao_equilibrio_aa: r.valorizacaoEquilibrioAA == null ? null : Math.round(r.valorizacaoEquilibrioAA * 100) / 100,
    },
  }), [valorImovel, aluguelMensal, anos, valorizacaoAA, rendimentoAA, financiar, r.vencedor, dif, r.valorizacaoEquilibrioAA]))

  const veredito = r.vencedor === 'COMPRAR'
    ? { txt: 'Comprar compensa', cor: VERDE }
    : r.vencedor === 'ALUGAR' ? { txt: 'Alugar e aplicar compensa', cor: AMBAR } : { txt: 'Empate', cor: '#e8eaf0' }

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_ALUGUEL size={20} className="text-av-green" aria-hidden="true" />Alugar × comprar</h1>
        <BotaoAjuda titulo="Como funciona">
          <p>Quem <b>compra</b> usa o dinheiro (entrada + custos) e passa a pagar parcela e custos do imóvel, mas fica com um bem que valoriza. Quem <b>aluga</b> deixa esse dinheiro <b>aplicado rendendo</b> e paga o aluguel.</p>
          <p>Para ser justo, os dois gastam o mesmo por mês: sempre que um caminho sai mais barato no mês, a diferença é aplicada no outro. No fim comparamos o <b>patrimônio</b> de cada um.</p>
          <p>O resultado depende muito da <b>valorização</b> e do <b>rendimento</b>; por isso mostramos a valorização em que os dois empatam. Valores nominais.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Não considera benefícios não financeiros (estabilidade, liberdade para mudar) nem FGTS. Não é recomendação financeira.
      </p>

      <div className="grid gap-4 lg:grid-cols-2 mb-4">
        <div className="space-y-4">
          <Card>
            <h2 className="text-[15px] font-semibold text-white mb-3">Imóvel e aluguel</h2>
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Valor do imóvel">
                  <InputMoeda value={valorImovel} onChange={setValorImovel} placeholder="R$ 0,00" aria-label="Valor do imóvel" />
                </Field>
                <Field label="Aluguel mensal (1º ano)">
                  <InputMoeda value={aluguelMensal} onChange={setAluguelMensal} placeholder="R$ 0,00" aria-label="Aluguel mensal" />
                </Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Horizonte (anos)">
                  <Input type="number" min={1} max={40} value={anos || ''} onChange={(e) => setAnos(Math.floor(num(e.target.value)))} aria-label="Horizonte em anos" />
                </Field>
                <CampoPct label="Valorização do imóvel (% a.a.)" value={valorizacaoAA} onChange={setValorizacaoAA} />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <CampoPct label="Reajuste do aluguel (% a.a.)" value={reajusteAluguelAA} onChange={setReajusteAluguelAA} />
                <CampoPct label="Custos de manter (% a.a.)" value={custoManterAA} onChange={setCustoManterAA} step={0.1} />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <CampoPct label="Custos de compra (%)" value={custoCompraPct} onChange={setCustoCompraPct} step={0.1} />
                <CampoPct label="Custos de venda (%)" value={custoVendaPct} onChange={setCustoVendaPct} step={0.1} />
              </div>
              <p className="text-[12.5px]" style={{ color: MUTED }}>
                Custos de compra: ITBI, escritura e registro. Custos de manter: IPTU, manutenção e seguro que o dono paga (quem aluga não paga). Custos de venda: corretagem ao fim do horizonte.
              </p>
            </div>
          </Card>

          <Card>
            <h2 className="text-[15px] font-semibold text-white mb-3">Dinheiro aplicado</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <CampoPct label="Rendimento (% a.a. bruto)" value={rendimentoAA} onChange={setRendimentoAA} step={0.1} />
              <CampoPct label="IR sobre o rendimento (%)" value={irPct} onChange={setIrPct} />
            </div>
          </Card>

          <Card>
            <label className="flex items-start gap-2 cursor-pointer mb-1">
              <input type="checkbox" checked={financiar} onChange={(e) => setFinanciar(e.target.checked)} className="mt-1 accent-[#00c896]" />
              <span className="text-[14px] text-white">
                Comprar financiado
                <span className="block text-[12.5px]" style={{ color: MUTED }}>Desmarcado = compra à vista com recursos próprios.</span>
              </span>
            </label>
            {financiar && (
              <div className="space-y-3 mt-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <CampoPct label="Entrada (%)" value={entradaPct} onChange={setEntradaPct} />
                  <CampoPct label="Juros (% a.a.)" value={jurosFinAA} onChange={setJurosFinAA} step={0.1} />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Prazo (anos)">
                    <Input type="number" min={1} max={35} value={prazoFinAnos || ''} onChange={(e) => setPrazoFinAnos(Math.floor(num(e.target.value)))} aria-label="Prazo do financiamento" />
                  </Field>
                  <Field label="Sistema">
                    <Segmented value={sistema} opcoes={[{ value: 'PRICE', label: 'Price' }, { value: 'SAC', label: 'SAC' }]}
                      onChange={(v) => setSistema(v as SistemaAmortizacao)} />
                  </Field>
                </div>
                <p className="text-[12.5px]" style={{ color: MUTED }}>Seguros e taxas do financiamento não entram; some-os aos custos de manter se quiser.</p>
              </div>
            )}
          </Card>
        </div>

        <Card data-testid="aluguel-resultado" className="self-start">
          <h2 className="text-[15px] font-semibold text-white mb-3">Resultado em {anos || 0} {anos === 1 ? 'ano' : 'anos'}</h2>
          {r.erro && <p className="text-[14px]" style={{ color: AMBAR }}>Informe o valor do imóvel, o aluguel e um horizonte de 1 a 40 anos.</p>}
          {!r.erro && (
            <>
              <p className="text-[18px] font-bold mb-3" style={{ color: veredito.cor }} data-testid="aluguel-veredito">
                {veredito.txt}{r.vencedor !== 'EMPATE' && <> — {formatBRL(Math.abs(r.diferenca))} a mais de patrimônio</>}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Destaque titulo="Patrimônio ao comprar" valor={formatBRL(r.patrimonioComprar)}
                  sub={`imóvel ${formatBRL(r.valorImovelFinal)}${r.saldoDevedorFinal > 0 ? ` − dívida ${formatBRL(r.saldoDevedorFinal)}` : ''}`} />
                <Destaque titulo="Patrimônio ao alugar" valor={formatBRL(r.patrimonioAlugar)} sub="dinheiro aplicado" data-testid="aluguel-patrimonio" />
                <Destaque titulo="Sai do bolso no dia 0 (comprar)" valor={formatBRL(r.desembolsoInicialCompra)} sub="entrada + custos de compra; o aluguel aplica isso" />
                <Destaque titulo="Aluguel ÷ valor do imóvel" valor={`${pct(r.rendaAluguelBrutaAA)} a.a.`}
                  sub={r.rendaAluguelBrutaAA < rendimentoAA * (1 - irPct / 100) ? 'abaixo do rendimento líquido da aplicação' : 'acima do rendimento líquido da aplicação'} />
                {financiar && <Destaque titulo="1ª parcela do financiamento" valor={formatBRL(r.primeiraParcelaFin)} sub={sistema === 'SAC' ? 'SAC: parcela diminui com o tempo' : 'Price: parcela fixa'} />}
                <Destaque titulo="Valorização de equilíbrio" valor={r.valorizacaoEquilibrioAA == null ? '—' : `${pct(r.valorizacaoEquilibrioAA)} a.a.`}
                  sub="acima disso comprar vence" data-testid="aluguel-equilibrio" />
              </div>
            </>
          )}
        </Card>
      </div>

      {!r.erro && r.linhas.length > 0 && (
        <Card className="mb-4">
          <h2 className="text-[15px] font-semibold text-white mb-1">Ano a ano</h2>
          <p className="text-[12.5px] mb-3" style={{ color: MUTED }}>Patrimônio de cada caminho ao fim de cada ano (imóvel já descontado dos custos de venda e da dívida).</p>
          <div className="max-h-[28rem] overflow-auto rounded-lg border border-white/10">
            <table className="w-full text-[14px]" data-testid="aluguel-tabela">
              <thead className="sticky top-0 bg-[#1a1f2e]">
                <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
                  <th className="py-2 px-3">Ano</th><th className="py-2 px-3 text-right">Valor do imóvel</th>
                  {financiar && <th className="py-2 px-3 text-right">Saldo devedor</th>}
                  <th className="py-2 px-3 text-right">Comprar</th><th className="py-2 px-3 text-right">Alugar</th>
                </tr>
              </thead>
              <tbody>
                {r.linhas.map((l) => (
                  <tr key={l.ano} className="border-t border-white/5">
                    <td className="py-1.5 px-3 text-white/80">{Number.isInteger(l.ano) ? l.ano : l.ano.toFixed(1)}</td>
                    <td className="py-1.5 px-3 text-right">{formatBRL(l.valorImovel)}</td>
                    {financiar && <td className="py-1.5 px-3 text-right">{formatBRL(l.saldoDevedor)}</td>}
                    <td className="py-1.5 px-3 text-right font-semibold" style={{ color: l.patrimonioComprar >= l.patrimonioAlugar ? VERDE : '#fff' }}>{formatBRL(l.patrimonioComprar)}</td>
                    <td className="py-1.5 px-3 text-right font-semibold" style={{ color: l.patrimonioAlugar > l.patrimonioComprar ? VERDE : '#fff' }}>{formatBRL(l.patrimonioAlugar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="text-[12.5px]" style={{ color: MUTED }}>
        Estimativa informativa com taxas constantes. Valorização e rendimento reais variam; teste vários cenários antes de decidir.
      </p>
    </div>
  )
}
