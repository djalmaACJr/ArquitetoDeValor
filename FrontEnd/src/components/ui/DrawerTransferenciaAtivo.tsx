import { useMemo, useState } from 'react'
import { ArrowRightLeft } from 'lucide-react'
import { Drawer, Field, Input, SelectDark } from './shared'
import DrawerAtivo from './DrawerAtivo'
import { useInvestimentosAtivos } from '../../hooks/useInvestimentosAtivos'
import { useInvestimentosPosicoes } from '../../hooks/useInvestimentosPosicoes'
import { useTransferenciaAtivo } from '../../hooks/useTransferenciaAtivo'
import { useContas } from '../../hooks/useContas'
import { useCategorias } from '../../hooks/useCategorias'
import { calcularLiquidacao } from '../../lib/liquidacao'
import { formatMoeda } from '../../lib/utils'
import type { InvestimentoAtivo } from '../../types'

const MUTED = '#8b92a8'
const NOVO = '__novo__'
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const TIPOS_NAO_TRANSFERIVEIS = ['RENDA_FIXA', 'TESOURO_DIRETO']

// Transfere a posição de um ativo para outro CARREGANDO O CUSTO (sem ganho/
// perda): liquidação de fundo com entrega de cotas de outro (ex.: RBRR11 →
// PCIP11), incorporação, troca de ticker. O destino precisa já estar
// cadastrado — se ainda não for, dá para cadastrá-lo ali mesmo (opção "Cadastrar novo
// ativo…" no seletor de destino). Cria um par VENDA+COMPRA ligado.
export default function DrawerTransferenciaAtivo({ ativo, onClose, onToast }: {
  ativo: InvestimentoAtivo; onClose: () => void; onToast: (m: string) => void
}) {
  const { ativos } = useInvestimentosAtivos()
  const { posicoes } = useInvestimentosPosicoes({ ativo_id: ativo.id })
  const { categorias } = useCategorias()
  const { criar } = useTransferenciaAtivo()
  const { contas } = useContas()

  const saldos = useMemo(
    () => posicoes.filter((p) => p.status === 'ATIVA' && Number(p.quantidade) > 0),
    [posicoes],
  )
  const [contaId, setContaId] = useState('')
  const [destinoId, setDestinoId] = useState('')
  const [contaDestinoId, setContaDestinoId] = useState('')
  const [qtdSaida, setQtdSaida] = useState('')
  const [qtdEntrada, setQtdEntrada] = useState('')
  const [custoTotal, setCustoTotal] = useState('')
  const [data, setData] = useState(hoje())
  const [salvando, setSalvando] = useState(false)
  const [cadastrando, setCadastrando] = useState(false)
  const [modo, setModo] = useState<'TROCA' | 'LIQUIDACAO'>('TROCA')
  const [liq, setLiq] = useState({ valorPorCota: '', fator: '', precoDestino: '', dinheiroPorCota: '', aliquota: '20' })
  const [irManual, setIrManual] = useState('')
  const [dataCaixa, setDataCaixa] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const liquidacao = modo === 'LIQUIDACAO'
  // "1.234,56" e "1234.56" valem; texto inválido é barrado no confirmar
  const parse = (v: string) => { const t = v.replace(/\s/g, ''); return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) }
  const num = (v: string) => parse(v) || 0

  const posicao = saldos.find((p) => p.conta_id === (contaId || saldos[0]?.conta_id))
  const contaEfetiva = posicao?.conta_id ?? ''
  // Conta de destino: só contas ATIVAS do MESMO TIPO da conta de origem; padrão = a própria origem.
  const tipoContaOrigem = contas.find((c) => c.conta_id === contaEfetiva)?.tipo
  const contasDestino = useMemo(
    () => contas.filter((c) => c.ativa && c.tipo === tipoContaOrigem),
    [contas, tipoContaOrigem],
  )
  const contaDestinoEfetiva = contasDestino.some((c) => c.conta_id === contaDestinoId) ? contaDestinoId : contaEfetiva
  // Destinos: ativos do MESMO tipo e moeda, com ou sem posição (a transferência cria a posição).
  const destinos = useMemo(
    () => ativos.filter((a) => a.id !== ativo.id && a.tipo_ativo === ativo.tipo_ativo && a.moeda === ativo.moeda &&
      !TIPOS_NAO_TRANSFERIVEIS.includes(a.tipo_ativo)),
    [ativos, ativo],
  )
  const destinoValido = destinos.some((a) => a.id === destinoId) ? destinoId : ''
  const qtdSaidaNum = qtdSaida ? num(qtdSaida) : Number(posicao?.quantidade ?? 0)
  const custoPadrao = posicao ? Math.round(qtdSaidaNum * Number(posicao.preco_custo) * 100) / 100 : 0
  const fmt = (v: number) => formatMoeda(v, ativo.moeda)
  const calc = calcularLiquidacao({
    quantidade: qtdSaidaNum, precoMedio: Number(posicao?.preco_custo ?? 0),
    valorPorCota: num(liq.valorPorCota), fator: num(liq.fator), precoDestino: num(liq.precoDestino),
    dinheiroPorCota: num(liq.dinheiroPorCota), aliquotaIrPct: num(liq.aliquota),
  })
  const ir = irManual ? num(irManual) : calc.ir
  const dinheiro = Math.round(Math.max(0, calc.dinheiroBruto - ir) * 100) / 100

  async function confirmar() {
    const entrada = liquidacao && !qtdEntrada ? calc.inteiras : num(qtdEntrada)
    if (!posicao) { onToast('Sem posição ativa para transferir.'); return }
    const digitados = [qtdSaida, qtdEntrada, custoTotal, irManual, ...(liquidacao ? [liq.valorPorCota, liq.fator, liq.precoDestino, liq.dinheiroPorCota, liq.aliquota] : [])]
    if (digitados.some((v) => v && !Number.isFinite(parse(String(v))))) { onToast('Há um número digitado em formato inválido.'); return }
    if (!destinoValido) { onToast('Escolha o ativo de destino.'); return }
    if (!(entrada > 0)) { onToast('Informe a quantidade recebida.'); return }
    if (liquidacao) {
      if (!(num(liq.valorPorCota) > 0 && num(liq.precoDestino) > 0)) { onToast('Informe o valor de liquidação e o custo da cota recebida.'); return }
      if (dinheiro > 0 && (!dataCaixa || !categoriaId)) { onToast('Informe a data e a categoria do dinheiro.'); return }
    }
    setSalvando(true)
    const res = await criar({
      ativo_origem_id: ativo.id, conta_origem_id: contaEfetiva, ativo_destino_id: destinoValido,
      conta_destino_id: contaDestinoEfetiva || undefined,
      quantidade_saida: qtdSaida ? qtdSaidaNum : undefined,
      quantidade_entrada: entrada,
      custo_total: liquidacao ? Math.round(entrada * num(liq.precoDestino) * 100) / 100 : custoTotal ? num(custoTotal) : undefined,
      data_operacao: data,
      ...(liquidacao && {
        valor_saida: calc.valorSaida,
        caixa: dinheiro > 0 ? { valor: dinheiro, data: dataCaixa, categoria_id: categoriaId } : undefined,
      }),
    })
    setSalvando(false)
    if (!res.ok) { onToast(res.erro ?? 'Erro ao transferir'); return }
    onToast(data > hoje() ? 'Operação agendada! O saldo muda na data informada.' : 'Posição transferida!')
    onClose()
  }

  return (
    <Drawer open onClose={onClose} titulo={`Transferir · ${ativo.ticker}`} subtitulo={liquidacao ? 'Encerra o ativo com entrega de cotas e dinheiro' : 'Migra a posição para outro ativo, carregando o custo'}
      rodape={
        <button onClick={confirmar} disabled={salvando || !posicao}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-[14px] font-semibold text-white disabled:opacity-50"
          style={{ background: '#3b82f6' }}>
          <ArrowRightLeft size={15} /> {salvando ? 'Salvando…' : data > hoje() ? 'Agendar operação' : 'Transferir posição'}
        </button>
      }>
      <div className="grid grid-cols-2 gap-2">
        {([['TROCA', 'Troca de cotas'], ['LIQUIDACAO', 'Liquidação']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={modo === id} onClick={() => setModo(id)}
            className={`px-3 py-2 rounded-lg border text-[13px] font-medium ${modo === id ? 'border-blue-400/60 bg-blue-400/10 text-white' : 'border-white/10 text-white/60'}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="text-[12px] mt-2 rounded-lg border border-blue-400/30 bg-blue-400/[0.06] px-3 py-2" style={{ color: '#93c5fd' }}>
        {liquidacao
          ? 'O ativo é encerrado pelo valor de liquidação, o destino entra com custo novo e o dinheiro vai para o extrato. Use os números do fato relevante.'
          : 'Use em incorporação ou troca de ticker: o custo passa para o destino, sem ganho nem perda.'}
        {' '}Com data futura, a operação fica agendada. Proventos e histórico do ativo de origem permanecem nele.
      </p>

      {saldos.length === 0 ? (
        <p className="text-[13px] mt-3" style={{ color: MUTED }}>Este ativo não tem posição ativa para transferir.</p>
      ) : (
        <div className="space-y-4 mt-3">
          {saldos.length > 1 && (
            <Field label="Conta de origem">
              <SelectDark value={contaEfetiva} onChange={(e) => setContaId(e.target.value)}>
                {saldos.map((p) => <option key={p.id} value={p.conta_id}>{p.contas?.nome ?? '—'} · {p.quantidade} un.</option>)}
              </SelectDark>
            </Field>
          )}
          <p className="text-[13px]" style={{ color: MUTED }}>
            Posição: <span className="text-white">{posicao?.quantidade} un.</span> · PM {fmt(Number(posicao?.preco_custo ?? 0))}
          </p>

          <Field label="Ativo de destino">
            <SelectDark value={destinoValido} onChange={(e) => { if (e.target.value === NOVO) setCadastrando(true); else setDestinoId(e.target.value) }}>
              <option value="">Selecione…</option>
              {destinos.map((a) => <option key={a.id} value={a.id}>{a.ticker} — {a.nome}</option>)}
              <option value={NOVO}>➕ Cadastrar novo ativo…</option>
            </SelectDark>
            {destinos.length === 0 && (
              <p className="text-[12px] mt-1" style={{ color: MUTED }}>Nenhum outro ativo do mesmo tipo e moeda cadastrado — use “Cadastrar novo ativo…” para criar o destino aqui mesmo.</p>
            )}
          </Field>

          {contasDestino.length > 1 && (
            <Field label="Conta de destino">
              <SelectDark value={contaDestinoEfetiva} onChange={(e) => setContaDestinoId(e.target.value)}>
                {contasDestino.map((c) => <option key={c.conta_id} value={c.conta_id}>{c.nome}{c.conta_id === contaEfetiva ? ' (mesma da origem)' : ''}</option>)}
              </SelectDark>
              <p className="text-[12px] mt-1" style={{ color: MUTED }}>Só contas do mesmo tipo da conta de origem.</p>
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantidade que sai">
              <Input inputMode="decimal" placeholder={String(posicao?.quantidade ?? '')} value={qtdSaida} onChange={(e) => setQtdSaida(e.target.value)} />
            </Field>
            <Field label="Quantidade recebida">
              <Input inputMode="decimal" placeholder={liquidacao && calc.inteiras ? String(calc.inteiras) : ''} value={qtdEntrada} onChange={(e) => setQtdEntrada(e.target.value)} />
            </Field>
          </div>

          {!liquidacao ? (
            <Field label="Custo transferido (opcional)">
              <Input inputMode="decimal" placeholder={String(custoPadrao)} value={custoTotal} onChange={(e) => setCustoTotal(e.target.value)} />
              <p className="text-[12px] mt-1" style={{ color: MUTED }}>
                Padrão: {fmt(custoPadrao)} (quantidade × preço médio). Reduza se parte da liquidação foi paga em dinheiro.
              </p>
            </Field>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Liquidação por cota que sai">
                  <Input inputMode="decimal" value={liq.valorPorCota} onChange={(e) => setLiq((v) => ({ ...v, valorPorCota: e.target.value }))} />
                </Field>
                <Field label="Fator (cotas recebidas por cota)">
                  <Input inputMode="decimal" value={liq.fator} onChange={(e) => setLiq((v) => ({ ...v, fator: e.target.value }))} />
                </Field>
                <Field label="Custo de cada cota recebida">
                  <Input inputMode="decimal" value={liq.precoDestino} onChange={(e) => setLiq((v) => ({ ...v, precoDestino: e.target.value }))} />
                </Field>
                <Field label="Dinheiro por cota (antes do IR)">
                  <Input inputMode="decimal" value={liq.dinheiroPorCota} onChange={(e) => setLiq((v) => ({ ...v, dinheiroPorCota: e.target.value }))} />
                </Field>
                <Field label="IR sobre o ganho (%)">
                  <Input inputMode="decimal" value={liq.aliquota} onChange={(e) => setLiq((v) => ({ ...v, aliquota: e.target.value }))} />
                </Field>
                <Field label="IR retido (total)">
                  <Input inputMode="decimal" placeholder={String(calc.ir)} value={irManual} onChange={(e) => setIrManual(e.target.value)} />
                </Field>
                <Field label="Data do dinheiro">
                  <Input type="date" value={dataCaixa} onChange={(e) => setDataCaixa(e.target.value)} />
                </Field>
                <Field label="Categoria do dinheiro">
                  <SelectDark value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                    <option value="">Selecione…</option>
                    {categorias.filter((c) => !c.protegida && c.ativa).map((c) => {
                      const pai = c.id_pai ? categorias.find((p) => p.id === c.id_pai) : null
                      return <option key={c.id} value={c.id}>{pai ? `${pai.descricao} › ` : ''}{c.descricao}</option>
                    })}
                  </SelectDark>
                </Field>
              </div>
              <ul className="rounded-lg border border-white/10 px-3 py-2 text-[13px] space-y-1" style={{ color: MUTED }}>
                <li>Saída: <span className="text-white">{fmt(calc.valorSaida)}</span></li>
                <li>Entrada: <span className="text-white">{qtdEntrada ? num(qtdEntrada) : calc.inteiras} cotas</span></li>
                <li>A receber em dinheiro: <span className="text-white">{fmt(dinheiro)}</span></li>
                {calc.fracao > 0 && (
                  <li>Fração de {calc.fracao.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} cota (ref. {fmt(calc.valorFracao)}): vai a leilão e <strong>não é lançada</strong>; registre quando receber.</li>
                )}
              </ul>
            </>
          )}

          <Field label={liquidacao ? 'Data de entrega das cotas' : 'Data'}>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </Field>
        </div>
      )}
      {cadastrando && (
        <DrawerAtivo ativo={null} tipoInicial={ativo.tipo_ativo} onClose={() => setCadastrando(false)} onToast={onToast}
          onCriado={(novo) => {
            if (novo.tipo_ativo !== ativo.tipo_ativo) { onToast('O destino precisa ser do mesmo tipo do ativo de origem — o novo ativo foi criado, mas não pode ser usado nesta transferência.'); return }
            if (novo.moeda !== ativo.moeda) { onToast(`O novo ativo está em ${novo.moeda}, mas a posição de origem é em ${ativo.moeda} — a transferência exige a mesma moeda.`); return }
            setDestinoId(novo.id)
          }} />
      )}
    </Drawer>
  )
}
