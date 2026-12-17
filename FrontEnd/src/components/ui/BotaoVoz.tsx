// App Android: comando por voz. Ouve e decide pela frase: lançamento e lembrete abrem o
// formulário preenchido para o usuário revisar; nota solta é salva na hora.
import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Mic } from 'lucide-react'
import DrawerLancamento, { type ValoresIniciais } from './DrawerLancamento'
import ModalLembrete from './ModalLembrete'
import { useContas } from '../../hooks/useContas'
import { useCategorias } from '../../hooks/useCategorias'
import { useBotaoArrastavel } from '../../hooks/useBotaoArrastavel'
import { useNotasRapidas } from '../../hooks/useNotasRapidas'
import { useEmEspacoDeAgregado } from '../../hooks/useEspacoAtivo'
import { buscarSugestoes } from '../../hooks/useAssistente'
import { interpretarComando, interpretarLembrete, interpretarNota, tipoDoComando, type LembreteFalado } from '../../lib/comandoVoz'
import { hojeLocal } from '../../lib/utils'

export default function BotaoVoz() {
  const { contas } = useContas()
  const { categorias } = useCategorias()
  const { criar: criarNota } = useNotasRapidas(false)
  // Lembretes e notas são 100% pessoais: no espaço de um agregado a voz só lança.
  const emEspacoDeAgregado = useEmEspacoDeAgregado()
  const [valores, setValores] = useState<ValoresIniciais | null>(null)
  const [lembrete, setLembrete] = useState<LembreteFalado | null>(null)
  const [ouvindo, setOuvindo] = useState(false)
  const [aviso, setAviso] = useState('')
  const arraste = useBotaoArrastavel('arqvalor:mic-posicao', 48)

  // APK antigo (sem o plugin) recebe este código por OTA: some o botão.
  if (!Capacitor.isPluginAvailable('SpeechRecognition')) return null

  const falhar = (msg: string) => { setAviso(msg); setTimeout(() => setAviso(''), 4000) }

  const ouvir = async () => {
    setOuvindo(true)
    try {
      const { SpeechRecognition } = await import('@capgo/capacitor-speech-recognition')
      if (!(await SpeechRecognition.available()).available) return falhar('Reconhecimento de voz indisponível neste aparelho.')
      const p = await SpeechRecognition.requestPermissions()
      if (p.speechRecognition !== 'granted') return falhar('Permissão do microfone negada.')
      const r = await SpeechRecognition.start({
        language: 'pt-BR', maxResults: 1, popup: true, partialResults: false,
        // Tolerância a pausas: sem isso o reconhecedor encerra no 1º respiro
        // (~1s) e o usuário precisa ensaiar a frase e falar corrido.
        allowForSilence: 3000,
        prompt: 'Ex.: recebi 200 reais de Ana hoje · lembrar de ligar amanhã às 15h · nota: comprar tinta',
      })
      const frase = r?.matches?.[0]
      if (!frase) return
      const tipoComando = emEspacoDeAgregado ? 'LANCAMENTO' : tipoDoComando(frase)
      if (tipoComando === 'LEMBRETE') {
        const l = interpretarLembrete(frase, hojeLocal())
        if (!l.descricao) return falhar('Não entendi o lembrete. Diga, por exemplo: lembrar de ligar amanhã às 15h.')
        setLembrete(l)
        return
      }
      if (tipoComando === 'NOTA') {
        const texto = interpretarNota(frase)
        if (!texto) return falhar('Não entendi a nota. Diga, por exemplo: nota, comprar tinta.')
        const r = await criarNota(texto)
        return falhar(r.ok ? `Nota salva: ${texto}` : r.erro ?? 'Não foi possível salvar a nota.')
      }
      const ativas = contas.filter((c) => c.ativa).map((c) => ({ id: c.conta_id, nome: c.nome }))
      // Protegida (Transferências) fica de fora: exige o par.
      const cats = categorias.filter((c) => c.ativa && !c.protegida).map((c) => ({ id: c.id, nome: c.descricao }))
      const f = interpretarComando(frase, ativas, hojeLocal(), cats)
      // O que não foi falado vem do padrão já aprendido do Assistente.
      const sugestao = f.descricao
        // Transferência não: a categoria é protegida e exige o par.
        ? (await buscarSugestoes(f.descricao).catch(() => [])).find((s) => !s.is_transferencia)
        : undefined
      setValores({
        tipo: f.tipo, valor: f.valor, descricao: f.descricao, data: f.data,
        contaId: f.contaId ?? sugestao?.conta_origem_id ?? null,
        categoriaId: f.categoriaId ?? sugestao?.categoria_id ?? null,
      })
    } catch {
      // Cancelar o diálogo do Android também cai aqui.
    } finally {
      setOuvindo(false)
    }
  }

  return (
    <>
      <button type="button" aria-label="Comando de voz: lançamento, lembrete ou nota (arraste para mudar de lugar)" disabled={ouvindo}
        onClick={() => { if (!arraste.foiArraste()) void ouvir() }} {...arraste.eventos}
        className="fixed z-40 w-12 h-12 rounded-full flex items-center justify-center shadow-lg select-none disabled:opacity-60"
        style={{ ...arraste.estilo, background: '#00c896', color: '#0d1220' }}>
        <Mic size={20} />
      </button>
      {aviso && (
        <p role="alert" className="fixed left-4 right-4 top-16 z-50 rounded-lg bg-[#1a1f2e] border border-white/10 px-3 py-2 text-[13px] text-white/85">
          {aviso}
        </p>
      )}
      {lembrete && (
        <ModalLembrete aberto agenda lembrete={null} descricaoInicial={lembrete.descricao} dataInicial={lembrete.data}
          horaInicial={lembrete.hora ?? undefined} onFechar={() => setLembrete(null)} />
      )}
      {valores && (
        <DrawerLancamento novoLancamento tipoInicial={valores.tipo} valoresIniciais={valores}
          onFechar={() => setValores(null)} onSalvo={() => setValores(null)} />
      )}
    </>
  )
}
