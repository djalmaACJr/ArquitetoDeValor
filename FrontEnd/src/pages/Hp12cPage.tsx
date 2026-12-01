// Simulador da calculadora financeira HP-12C (notação polonesa reversa). Motor puro em lib/hp12c.ts;
// nada é salvo nem enviado. Teclas desabilitadas = recursos não simulados (programação, estatística, datas).
import { useCallback, useEffect, useMemo, useState } from 'react'
import CalculadorasAbas from '../components/ui/CalculadorasAbas'
import BotaoAjuda from '../components/ui/BotaoAjuda'
import { Card } from '../components/ui/CardsCalculadora'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { ICONE_HP12C } from '../lib/iconesCalculadoras'
import { MUTED, VERDE, AMBAR } from '../lib/formatCalculadora'
import {
  TECLADO, estadoInicial, pressionar, textoVisor, executarSequencia, type DefTecla, type Hp12cEstado, type Tecla,
} from '../lib/hp12c'

const OURO = '#e0a030'
const AZUL = '#4da6ff'

interface CampoExemplo { id: string; label: string; valor: string }
interface Exemplo { titulo: string; descricao: string; campos: CampoExemplo[]; seq: (v: Record<string, string>) => string }

// Os valores são editáveis; a sequência de teclas é montada a partir deles (dinheiro que sai ganha CHS no modelo).
const EXEMPLOS: Exemplo[] = [
  { titulo: 'Valor futuro', descricao: 'Quanto vale uma aplicação única depois de n períodos.',
    campos: [{ id: 'pv', label: 'Valor aplicado (R$)', valor: '1000' }, { id: 'n', label: 'Meses', valor: '12' }, { id: 'i', label: 'Taxa (% a.m.)', valor: '1' }],
    seq: (v) => `${v.pv} CHS PV ${v.n} n ${v.i} i FV` },
  { titulo: 'Parcela de financiamento', descricao: 'Parcela fixa (Price). O sinal negativo é dinheiro que sai.',
    campos: [{ id: 'pv', label: 'Valor financiado (R$)', valor: '10000' }, { id: 'n', label: 'Parcelas', valor: '12' }, { id: 'i', label: 'Taxa (% a.m.)', valor: '2' }],
    seq: (v) => `${v.pv} PV ${v.n} n ${v.i} i PMT` },
  { titulo: 'Quanto tempo para chegar à meta?', descricao: 'Períodos para o valor aplicado virar a meta (n é arredondado para cima).',
    campos: [{ id: 'pv', label: 'Valor aplicado (R$)', valor: '1000' }, { id: 'fv', label: 'Meta (R$)', valor: '2000' }, { id: 'i', label: 'Taxa (% a.m.)', valor: '1' }],
    seq: (v) => `${v.pv} CHS PV ${v.fv} FV ${v.i} i n` },
  { titulo: 'Taxa de um parcelamento', descricao: 'Qual a taxa mensal embutida num parcelamento.',
    campos: [{ id: 'pv', label: 'Preço à vista (R$)', valor: '10000' }, { id: 'pmt', label: 'Valor da parcela (R$)', valor: '945,60' }, { id: 'n', label: 'Parcelas', valor: '12' }],
    seq: (v) => `${v.pv} PV ${v.pmt} CHS PMT ${v.n} n i` },
  { titulo: 'Aportes no início do mês', descricao: 'Aportes mensais com pagamento no início (g BEG). Depois, g 8 volta ao modo END.',
    campos: [{ id: 'pmt', label: 'Aporte mensal (R$)', valor: '200' }, { id: 'n', label: 'Meses', valor: '24' }, { id: 'i', label: 'Taxa (% a.m.)', valor: '1' }],
    seq: (v) => `g 7 ${v.pmt} CHS PMT ${v.n} n ${v.i} i FV` },
  { titulo: 'Taxa mensal → anual', descricao: 'Taxa anual equivalente: ((1 + i/100)^12 − 1) × 100.',
    campos: [{ id: 'i', label: 'Taxa (% a.m.)', valor: '1' }],
    seq: (v) => `${v.i} ENTER 100 / 1 + 12 YX 1 - 100 *` },
  { titulo: 'VPL (NPV)', descricao: 'Investimento inicial e entradas iguais (CFo, CFj, Nj), descontadas à taxa informada.',
    campos: [{ id: 'inv', label: 'Investimento (R$)', valor: '1000' }, { id: 'fl', label: 'Entrada por período (R$)', valor: '400' }, { id: 'nj', label: 'Nº de entradas', valor: '3' }, { id: 'i', label: 'Taxa (% por período)', valor: '10' }],
    seq: (v) => `${v.inv} CHS g PV ${v.fl} g PMT ${v.nj} g FV ${v.i} i f PV` },
  { titulo: 'TIR (IRR)', descricao: 'Taxa que zera o VPL do fluxo (precisa de saída e entrada).',
    campos: [{ id: 'inv', label: 'Investimento (R$)', valor: '1000' }, { id: 'fl', label: 'Entrada por período (R$)', valor: '400' }, { id: 'nj', label: 'Nº de entradas', valor: '3' }],
    seq: (v) => `${v.inv} CHS g PV ${v.fl} g PMT ${v.nj} g FV f FV` },
  { titulo: 'Amortização', descricao: 'No X ficam os juros pagos; x≷y mostra o principal; RCL PV, o novo saldo.',
    campos: [{ id: 'pv', label: 'Valor financiado (R$)', valor: '10000' }, { id: 'n', label: 'Parcelas', valor: '12' }, { id: 'i', label: 'Taxa (% a.m.)', valor: '2' }, { id: 'k', label: 'Parcelas a amortizar', valor: '1' }],
    seq: (v) => `${v.pv} PV ${v.n} n ${v.i} i PMT ${v.k} f N` },
]

const valoresIniciais = (): Record<string, string> =>
  Object.fromEntries(EXEMPLOS.flatMap((ex) => ex.campos.map((c) => [`${ex.titulo}.${c.id}`, c.valor])))
const NUMERO_VALIDO = /^[0-9]+([.,][0-9]+)?$/

const ATALHOS: Record<string, Tecla> = {
  '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
  '.': '.', ',': '.', '+': '+', '-': '-', '*': '*', '/': '/', Enter: 'ENTER', Backspace: 'CLX',
  n: 'N', i: 'I', p: 'PV', m: 'PMT', v: 'FV', c: 'CHS', s: 'STO', r: 'RCL', f: 'F', g: 'G',
}

const nf = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 6 })

function BotaoTecla({ def, estado, onPress }: { def: DefTecla; estado: Hp12cEstado; onPress: (t: Tecla) => void }) {
  const ativoF = estado.shift === 'f' && !!def.f
  const ativoG = estado.shift === 'g' && !!def.g
  const enter = def.tipo === 'enter'
  const fundo = def.tipo === 'f' ? OURO : def.tipo === 'g' ? AZUL : '#2b3247'
  const cor = def.tipo ? '#0d1220' : '#e8eaf0'
  return (
    <div className={`flex flex-col ${enter ? 'row-span-2' : ''}`}>
      <span className="h-3.5 text-[9px] sm:text-[10px] leading-none text-center font-semibold truncate" style={{ color: OURO }}>{def.f ?? ''}</span>
      <button type="button" disabled={def.desabilitada}
        data-testid={`hp-tecla-${def.id}`} aria-label={def.label}
        title={def.desabilitada ? 'Recurso não simulado' : undefined}
        onClick={() => onPress(def.id as Tecla)}
        className={`flex-1 min-h-[2.6rem] rounded-md border text-[13px] sm:text-[14px] font-semibold flex items-center justify-center transition-transform active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed ${enter ? 'min-h-[5.6rem]' : ''}`}
        style={{
          background: fundo, color: cor,
          borderColor: ativoF ? OURO : ativoG ? AZUL : 'rgba(255,255,255,0.12)',
          boxShadow: ativoF ? `0 0 0 2px ${OURO}66` : ativoG ? `0 0 0 2px ${AZUL}66` : undefined,
        }}>
        {def.label}
      </button>
      <span className="h-3.5 text-[9px] sm:text-[10px] leading-none text-center font-semibold truncate" style={{ color: AZUL }}>{def.g ?? ''}</span>
    </div>
  )
}

export default function Hp12cPage() {
  const [s, setS] = useState<Hp12cEstado>(estadoInicial)
  const [exemplo, setExemplo] = useState<string | null>(null)   // título do exemplo em execução
  const [valores, setValores] = useState<Record<string, string>>(valoresIniciais)

  const apertar = useCallback((t: Tecla) => { setExemplo(null); setS((p) => pressionar(p, t)) }, [])
  const reiniciar = () => { setExemplo(null); setS(estadoInicial()) }
  const valoresDe = (ex: Exemplo): Record<string, string> => Object.fromEntries(ex.campos.map((c) => [c.id, (valores[`${ex.titulo}.${c.id}`] ?? '').trim()]))
  const valido = (ex: Exemplo) => ex.campos.every((c) => NUMERO_VALIDO.test((valores[`${ex.titulo}.${c.id}`] ?? '').trim()))
  const executar = (ex: Exemplo) => { setExemplo(ex.titulo); setS(executarSequencia(estadoInicial(), ex.seq(valoresDe(ex)))) }
  const restaurar = (ex: Exemplo) => setValores((p) => ({ ...p, ...Object.fromEntries(ex.campos.map((c) => [`${ex.titulo}.${c.id}`, c.valor])) }))

  // Teclado do computador (ignora campos de texto e atalhos com Ctrl/Alt/Cmd).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = ATALHOS[e.key]
      if (!t) return
      e.preventDefault()
      apertar(t)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [apertar])

  const visor = textoVisor(s)
  const [x, y, z, t] = s.stack
  const { regs } = s

  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Ferramentas · Calculadoras · HP-12C',
    descricao: 'Simulador da calculadora financeira HP-12C (RPN)',
    dados: { visor, n: regs.n, i: regs.i, pv: regs.pv, pmt: regs.pmt, fv: regs.fv, modo: s.begin ? 'BEGIN' : 'END' },
  }), [visor, regs.n, regs.i, regs.pv, regs.pmt, regs.fv, s.begin]))

  const pendente = s.prefixo ?? (s.shift ? s.shift : null)

  return (
    <div className="p-5">
      <CalculadorasAbas />
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-[19px] font-semibold text-white flex items-center gap-2"><ICONE_HP12C size={20} className="text-av-green" aria-hidden="true" />Simulador HP-12C</h1>
        <BotaoAjuda titulo="Como usar">
          <p>A HP-12C usa <b>notação polonesa reversa (RPN)</b>: digite o primeiro número, aperte <b>ENTER</b>, digite o segundo e então a operação. Ex.: 3 ENTER 4 + → 7.</p>
          <p><b>Financeiro:</b> digite o valor e aperte a tecla (n, i, PV, PMT, FV) para <i>guardar</i>; aperte a tecla sem digitar nada para <i>calcular</i> aquele valor. Dinheiro que sai é negativo (CHS troca o sinal).</p>
          <p>As teclas <b style={{ color: OURO }}>f</b> (dourada, acima da tecla) e <b style={{ color: AZUL }}>g</b> (azul, abaixo) dão a função alternativa. <b style={{ color: OURO }}>f</b> + um dígito define as casas decimais.</p>
        </BotaoAjuda>
      </div>
      <p className="text-[13px] mb-4" style={{ color: MUTED }}>
        Simulador para aprender e conferir contas. Cobre pilha RPN, financeiro (n, i, PV, PMT, FV, BEGIN/END), % , Δ%, %T, funções matemáticas, memórias, VPL/TIR e amortização. Programação, estatística e datas não estão incluídas.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,640px)_1fr]">
        <div>
          <div className="rounded-2xl p-3 sm:p-4 border border-white/10" style={{ background: 'linear-gradient(180deg,#1b2033,#12172a)' }} data-testid="hp-corpo">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[13px] font-bold tracking-wide" style={{ color: OURO }}>HP 12C <span className="text-white/50 font-normal">Platinum</span></span>
              <button className="px-2.5 py-1 rounded-md text-[12px] bg-white/5 text-white/70 hover:bg-white/10 hover:text-white" onClick={reiniciar} data-testid="hp-reiniciar">Reiniciar</button>
            </div>
            <div className="rounded-lg px-3 py-2 mb-3 border border-black/30" style={{ background: '#b9c7a6' }}>
              <div className="flex items-center gap-3 h-4 text-[10px] font-bold" style={{ color: '#2b3a22' }} data-testid="hp-anunciadores">
                {s.shift === 'f' && <span>f</span>}
                {s.shift === 'g' && <span>g</span>}
                {s.prefixo && <span>{s.prefixo}</span>}
                {s.begin && <span>BEGIN</span>}
                {!pendente && !s.begin && <span aria-hidden="true">&nbsp;</span>}
              </div>
              <p className="text-right text-[34px] leading-tight font-mono tracking-wider truncate" style={{ color: '#1d2a17' }} data-testid="hp-visor" aria-live="polite">{visor}</p>
            </div>
            <div className="grid grid-cols-10 gap-x-1 gap-y-0.5" data-testid="hp-teclado">
              {TECLADO.map((def) => <BotaoTecla key={def.id} def={def} estado={s} onPress={apertar} />)}
            </div>
          </div>
          <p className="text-[12.5px] mt-2" style={{ color: MUTED }}>
            Teclado do computador: dígitos, <b>+ − * /</b>, <b>Enter</b>, <b>Backspace</b> (CLx), e as letras n, i, p (PV), m (PMT), v (FV), c (CHS), s (STO), r (RCL), f, g.
          </p>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="text-[15px] font-semibold text-white mb-1">Exemplos guiados</h2>
            <p className="text-[12.5px] mb-3" style={{ color: MUTED }}>
              Altere os valores e clique em <b>Executar</b> para ver as teclas rodando na calculadora. Digite os valores sempre positivos: o exemplo já usa CHS onde o dinheiro sai.
            </p>
            <ul className="space-y-2">
              {EXEMPLOS.map((ex) => {
                const ok = valido(ex)
                return (
                  <li key={ex.titulo} className={`rounded-lg border p-2.5 ${exemplo === ex.titulo ? 'border-av-green/50 bg-av-green/5' : 'border-white/10'}`} data-testid="hp-exemplo">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-white">{ex.titulo}</p>
                        <p className="text-[12.5px]" style={{ color: MUTED }}>{ex.descricao}</p>
                      </div>
                      <div className="shrink-0 flex gap-1.5">
                        <button className="px-2 py-1 rounded-md text-[12.5px] text-white/50 hover:text-white" onClick={() => restaurar(ex)} title="Voltar aos valores do exemplo">Padrão</button>
                        <button className="px-2.5 py-1 rounded-md text-[12.5px] bg-white/5 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                          disabled={!ok} onClick={() => executar(ex)} data-testid="hp-exemplo-executar">Executar</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                      {ex.campos.map((c) => {
                        const chave = `${ex.titulo}.${c.id}`
                        const invalido = !NUMERO_VALIDO.test((valores[chave] ?? '').trim())
                        return (
                          <label key={c.id} className="block">
                            <span className="block text-[11.5px] mb-0.5" style={{ color: MUTED }}>{c.label}</span>
                            <input type="text" inputMode="decimal" value={valores[chave] ?? ''} aria-label={`${ex.titulo}: ${c.label}`} aria-invalid={invalido}
                              onChange={(e) => setValores((p) => ({ ...p, [chave]: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === 'Enter' && ok) executar(ex) }}
                              className={`w-full rounded-md bg-[#252d42] px-2 py-1 text-[13.5px] text-white border outline-none focus:border-av-green ${invalido ? 'border-red-400/70' : 'border-white/10'}`} />
                          </label>
                        )
                      })}
                    </div>
                    <p className="text-[12.5px] font-mono mt-2 break-words" style={{ color: ok ? AMBAR : MUTED }}>
                      {ok ? ex.seq(valoresDe(ex)) : 'Informe apenas números (use vírgula ou ponto para decimais).'}
                    </p>
                  </li>
                )
              })}
            </ul>
          </Card>

          <Card data-testid="hp-registradores">
            <h2 className="text-[15px] font-semibold text-white mb-3">Por dentro da calculadora</h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              <div>
                <p className="text-[12px] uppercase tracking-wide mb-1" style={{ color: MUTED }}>Pilha</p>
                {([['T', t], ['Z', z], ['Y', y], ['X', x]] as const).map(([r, v]) => (
                  <div key={r} className="flex justify-between text-[14px] font-mono"><span style={{ color: MUTED }}>{r}</span><span className="text-white">{nf(v)}</span></div>
                ))}
              </div>
              <div>
                <p className="text-[12px] uppercase tracking-wide mb-1" style={{ color: MUTED }}>Financeiro ({s.begin ? 'BEGIN' : 'END'})</p>
                {([['n', regs.n], ['i %', regs.i], ['PV', regs.pv], ['PMT', regs.pmt], ['FV', regs.fv]] as const).map(([r, v]) => (
                  <div key={r} className="flex justify-between text-[14px] font-mono"><span style={{ color: MUTED }}>{r}</span><span style={{ color: VERDE }}>{nf(v)}</span></div>
                ))}
              </div>
            </div>
            {s.fluxos.length > 0 && (
              <p className="text-[12.5px] mt-3 font-mono" style={{ color: MUTED }}>
                Fluxo: CFo {nf(s.cf0)}{s.fluxos.map((f) => ` · ${nf(f.v)}${f.count !== 1 ? ` ×${f.count}` : ''}`).join('')}
              </p>
            )}
          </Card>
        </div>
      </div>
      <p className="text-[12.5px] mt-4" style={{ color: MUTED }}>
        Simulação didática, sem vínculo com a HP. Pequenas diferenças em casos de borda (ex.: arredondamentos internos) podem existir em relação ao aparelho real.
      </p>
    </div>
  )
}
