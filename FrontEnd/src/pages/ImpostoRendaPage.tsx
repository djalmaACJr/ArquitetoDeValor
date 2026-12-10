// Relatório de apoio ao Imposto de Renda, a partir das operações e proventos.
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_IMPOSTO_RENDA } from '../lib/tutoriaisPaginas'
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import InvestimentosNav from '../components/ui/InvestimentosNav'
import LoadingMascote from '../components/ui/LoadingMascote'
import { SelectDark } from '../components/ui/shared'
import { useInvestimentosOperacoes } from '../hooks/useInvestimentosOperacoes'
import { useDividendos } from '../hooks/useDividendos'
import { usePtax } from '../hooks/usePtax'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { montarRelatorioIR, type OperacaoIR, type RelatorioIR } from '../lib/relatorioIR'
import { baixarArquivo } from '../lib/baixarArquivo'
import { formatBRL, hojeLocal, mesLabel } from '../lib/utils'

const MUTED = '#8b92a8'
const th = 'text-left font-medium py-1.5 pr-3 whitespace-nowrap'
const td = 'py-1.5 pr-3 whitespace-nowrap'
const num = (v: number) => v.toFixed(2).replace('.', ',')

function csv(r: RelatorioIR): string {
  const linhas: (string | number)[][] = [
    ['Bens e direitos', `31/12/${r.ano - 1}`, `31/12/${r.ano}`],
    ['Ativo', 'Tipo', 'Quantidade', 'Custo ano anterior', 'Custo do ano', 'Exterior'],
    ...r.bens.map((b) => [b.ticker, b.tipoAtivo, String(b.quantidade).replace('.', ','), num(b.custoAnterior), num(b.custo), b.exterior ? 'sim' : 'não']),
    [], ['Apuração mensal'],
    ['Mês', 'Resultado ações', 'Resultado ETF', 'Resultado FII', 'Resultado cripto', 'Prejuízo compensado', 'DARF 6015', 'DARF 4600'],
    ...r.meses.map((m) => [m.mes, num(m.acoes.resultado), num(m.etf.resultado), num(m.fii.resultado), num(m.cripto.resultado), num(m.prejuizoUsado), num(m.darfRendaVariavel), num(m.darfCripto)]),
    [], ['Proventos'], ['Tipo', 'Ativo', 'Valor'],
    ...r.proventos.map((p) => [p.tipo, p.ticker, num(p.valor)]),
  ]
  return linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
}

export default function ImpostoRendaPage() {
  const anoAtual = Number(hojeLocal().slice(0, 4))
  const [ano, setAno] = useState(anoAtual - 1)
  const { operacoes, loading: carregandoOps, error } = useInvestimentosOperacoes()
  const { dividendos, loading: carregandoDiv } = useDividendos()

  const datasUsd = useMemo(() => operacoes
    .filter((o) => (o.inv_posicoes?.inv_ativos?.moeda ?? 'BRL').toUpperCase() !== 'BRL')
    .map((o) => o.data_operacao), [operacoes])
  const temExterior = datasUsd.length > 0
  const { atual: ptaxAtual, taxaEm } = usePtax(datasUsd, temExterior)
  const carregando = carregandoOps || carregandoDiv || (temExterior && ptaxAtual == null)

  const relatorio = useMemo(() => {
    if (carregando) return null
    const ops: OperacaoIR[] = operacoes.flatMap((o) => {
      const ativo = o.inv_posicoes?.inv_ativos
      if (!ativo || !o.inv_posicoes) return []
      const exterior = (ativo.moeda ?? 'BRL').toUpperCase() !== 'BRL'
      const taxa = exterior ? (taxaEm(o.data_operacao) ?? 1) : 1
      return [{
        ativoId: o.inv_posicoes.ativo_id, ticker: ativo.ticker, nome: ativo.nome, tipoAtivo: ativo.tipo_ativo,
        exterior, tipo: o.tipo_operacao, quantidade: Number(o.quantidade),
        custo: Number(o.quantidade) * Number(o.preco_unitario) * taxa, valor: Number(o.valor_total) * taxa,
        data: o.data_operacao, criadoEm: o.created_at, idPar: o.id_par_transferencia ?? null,
      }]
    })
    const proventos = dividendos
      .filter((d) => d.transacoes?.status !== 'PROJECAO')
      .map((d) => ({
        ticker: d.inv_ativos?.ticker ?? '—', tipo: d.inv_tipos_dividendo?.nome ?? 'Provento',
        valor: Number(d.valor), data: d.data_pagamento,
      }))
    return montarRelatorioIR(ops, proventos, ano, hojeLocal())
  }, [carregando, operacoes, dividendos, ano, taxaEm])

  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Investimentos · Imposto de Renda',
    descricao: 'Apoio à declaração: bens, apuração mensal e proventos',
    dados: relatorio ? { ano, ativos: relatorio.bens.length, darf_total: relatorio.meses.reduce((s, m) => s + m.darfRendaVariavel + m.darfCripto, 0) } : {},
  }), [relatorio, ano]))

  const cartao = 'bg-[#1a1f2e] border border-white/10 rounded-xl p-4'

  return (
    <div className="p-4 md:p-6">
      <InvestimentosNav />
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-[20px] font-bold text-white">Imposto de Renda</h1>
            <p className="text-[13px]" style={{ color: MUTED }}>Bens e direitos, apuração mensal e proventos do ano.</p>
          </div>
          <div className="flex items-center gap-2" data-tutorial="ir-ano">
            <SelectDark aria-label="Ano-calendário" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
              {Array.from({ length: 6 }, (_, i) => anoAtual - i).map((a) => <option key={a} value={a}>Ano {a}</option>)}
            </SelectDark>
            <button type="button" disabled={!relatorio}
              onClick={() => relatorio && baixarArquivo(new Blob(['﻿' + csv(relatorio)], { type: 'text/csv;charset=utf-8' }), `imposto-renda-${ano}.csv`)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] border border-white/10 text-white/80 hover:bg-white/5 disabled:opacity-40">
              <Download size={14} /> CSV
            </button>
          </div>
        </div>

        {error && <p className="text-[13px]" style={{ color: '#ff5c7a' }}>{error}</p>}
        {carregando && <LoadingMascote />}

        {relatorio && (
          <>
            <p className="text-[12px] rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-white/80">
              Apoio ao preenchimento, não é apuração oficial. Não considera day trade, IR retido na fonte, bonificações nem
              come-cotas. Confira com os informes das corretoras. Renda fixa e Tesouro têm imposto retido na fonte e aparecem
              só em Bens e direitos.
            </p>

            <section className={cartao} data-tutorial="ir-apuracao">
              <h2 className="text-[14px] font-semibold text-white/80 mb-2">Apuração mensal (vendas)</h2>
              {relatorio.meses.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>Nenhuma venda de renda variável no ano.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] text-white/85">
                    <thead style={{ color: MUTED }}><tr>
                      {['Mês', 'Ações', 'ETF', 'FII', 'Cripto', 'Compensado', 'DARF 6015', 'DARF 4600'].map((h) => <th key={h} className={th}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {relatorio.meses.map((m) => (
                        <tr key={m.mes} className="border-t border-white/5">
                          <td className={td}>{mesLabel(m.mes)}</td>
                          <td className={td}>{formatBRL(m.acoes.resultado)}{m.acoesIsentas && m.acoes.resultado > 0 && <span style={{ color: MUTED }}> (isento)</span>}</td>
                          <td className={td}>{formatBRL(m.etf.resultado)}</td>
                          <td className={td}>{formatBRL(m.fii.resultado)}</td>
                          <td className={td}>{formatBRL(m.cripto.resultado)}{m.criptoIsenta && m.cripto.resultado > 0 && <span style={{ color: MUTED }}> (isento)</span>}</td>
                          <td className={td}>{formatBRL(m.prejuizoUsado)}</td>
                          <td className={`${td} font-semibold`}>{formatBRL(m.darfRendaVariavel)}</td>
                          <td className={`${td} font-semibold`}>{formatBRL(m.darfCripto)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[12px] mt-2" style={{ color: MUTED }}>
                Valores das colunas de ativos são lucro (ou prejuízo) das vendas. DARF vence no último dia útil do mês seguinte.
                Prejuízo a compensar: ações/ETF {formatBRL(relatorio.prejuizoComum)} · FII {formatBRL(relatorio.prejuizoFII)}.
              </p>
              {(relatorio.exterior.resultado !== 0) && (
                <p className="text-[13px] mt-2 text-white/85">
                  Exterior (declaração anual): resultado {formatBRL(relatorio.exterior.resultado)}, prejuízo compensado {formatBRL(relatorio.exterior.prejuizoUsado)},
                  imposto estimado <b>{formatBRL(relatorio.exterior.ir)}</b>.
                </p>
              )}
            </section>

            <section className={cartao} data-tutorial="ir-bens">
              <h2 className="text-[14px] font-semibold text-white/80 mb-2">Bens e direitos (pelo custo de aquisição)</h2>
              {relatorio.bens.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>Sem posições no período.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] text-white/85">
                    <thead style={{ color: MUTED }}><tr>
                      {['Ativo', 'Quantidade', `31/12/${ano - 1}`, ano === anoAtual ? 'Hoje' : `31/12/${ano}`].map((h) => <th key={h} className={th}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {relatorio.bens.map((b) => (
                        <tr key={b.ativoId} className="border-t border-white/5">
                          <td className={td}><b>{b.ticker}</b> <span style={{ color: MUTED }}>{b.nome === b.ticker ? '' : b.nome}{b.exterior ? ' · exterior' : ''}</span></td>
                          <td className={td}>{b.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 8 })}</td>
                          <td className={td}>{formatBRL(b.custoAnterior)}</td>
                          <td className={td}>{formatBRL(b.custo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={cartao} data-tutorial="ir-proventos">
              <h2 className="text-[14px] font-semibold text-white/80 mb-2">Proventos recebidos no ano</h2>
              {relatorio.proventos.length === 0 ? <p className="text-[13px]" style={{ color: MUTED }}>Nenhum provento no ano.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] text-white/85">
                    <thead style={{ color: MUTED }}><tr>{['Tipo', 'Ativo', 'Valor'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                    <tbody>
                      {relatorio.proventos.map((p) => (
                        <tr key={`${p.tipo}-${p.ticker}`} className="border-t border-white/5">
                          <td className={td}>{p.tipo}</td><td className={td}>{p.ticker}</td><td className={td}>{formatBRL(p.valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
      <TutorialTour pageKey="imposto-renda-v1" passos={TUTORIAL_IMPOSTO_RENDA} />
    </div>
  )
}
