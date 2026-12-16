// src/components/ui/shared.tsx
// Para mudar o Drawer (ex: trocar por modal), edite só este arquivo.
// Todas as páginas que importam daqui refletem automaticamente.
import { fonte } from '../../lib/tamanhoFonte'
import React, { useState, useEffect, useRef, Children, isValidElement } from 'react'
import { createPortal } from 'react-dom'
import * as RadixSelect from '@radix-ui/react-select'
import { X, Check, ChevronDown } from 'lucide-react'
import { formatBRL, parsearValorBR } from '../../lib/utils'
import { ehTelaDeToque } from '../../lib/tecladoMobile'
import type { TipoAtivoInvestimento } from '../../types'

const CORES_SM = [
  '#00c896','#4da6ff','#f0b429','#7F77DD',
  '#ff6b4a','#e91e8c','#ff7a00','#820ad1',
]
const CORES_ALL = [
  '#00c896','#00b894','#1abc9c','#2ecc71','#27ae60','#55efc4','#00d2d3','#00cec9',
  '#4da6ff','#0984e3','#2980b9','#00b1ea','#74b9ff','#0652DD','#1289A7','#6c5ce7',
  '#7F77DD','#820ad1','#9b59b6','#8e44ad','#a29bfe','#e056fd','#be2edd','#fd79a8',
  '#e91e8c','#e91e63','#e74c3c','#c0392b','#d63031','#ff7675','#e84393','#fd3153',
  '#ff7a00','#e67e22','#d35400','#f0b429','#f9ca24','#f0932b','#fdcb6e','#ffeaa7',
  '#607d8b','#636e72','#2d3436','#95a5a6','#7f8c8d','#34495e','#b2bec3','#dfe6e9',
]
const ICONES_SM = ['🏠','🍔','🚗','💊','💰','💳','📈','💼']
const ICONES_ALL = [...new Set([
  // Moradia
  '🏠','🏢','🔑','🛋','🛏','🚿','🪴','🧹',
  '💡','⚡','💧','🔧','🔨','🛠','🪣','📦',
  '🛁','🪞','🚪','🪟','🪑','🧺','🧼','🧽',
  // Alimentação
  '🍔','🍕','🍣','🍜','🥗','🥐','🛒','🍳',
  '🥩','🥦','🍷','🍺','☕','🧃','🍦','🎂',
  // Transporte
  '🚗','🚕','🚌','🛵','⛽','✈️','🚲','🚂',
  '🛻','🏍','🚁','⛵','🅿️','🗺','🧳','🎫',
  // Saúde & Bem-estar
  '💊','🩺','🏥','💉','🩹','🦷','👓','🧬',
  '🏋','🧘','🚴','🏊','🥗','😴','🧖','💆',
  // Educação & Trabalho
  '📚','🎓','✏️','🖊','📖','🏫','💼','🗂',
  '💻','📱','🖥','⌨️','📡','🖨','📠','🔬',
  // Finanças
  '💰','💳','💵','📈','📊','🏦','💎','🪙',
  '🤑','💸','🏧','📉','🔐','📑','🧾','💹',
  // Lazer & Entretenimento
  '🎮','🎵','🎬','🎭','🎨','🎯','⚽','🎾',
  '🏖','🎪','🎠','🎡','🎢','🎤','🎧','📺',
  // Vestuário & Beleza
  '👕','👟','👗','👔','🕶','💍','👜','💄',
  '🧴','🪒','💅','🧣','🧤','🎩','👠','🛍',
  // Família & Casa
  '👶','🧒','👧','👦','👨','👩','👴','👵',
  '🐶','🐱','🐾','🌱','🌻','🌿','🍃','🏡',
  // Serviços & Assinaturas
  '📺','📻','🔔','📧','📮','🗓','📅','⏰',
  '☎️','📞',
  '🔄','🧾','📋','📌','🗃','🗄','🔏','🏷',
])]

// ── Drawer ────────────────────────────────────────────────────
// Responsivo: full-width em mobile, 420px fixo em desktop.
// Desliza da direita. Para trocar para modal: edite só aqui.
export function Drawer({
  open, onClose, titulo, subtitulo, children, rodape, largura = 'normal', fecharAoClicarFora = true,
}: {
  open: boolean; onClose: () => void; titulo: string
  subtitulo?: string; children: React.ReactNode; rodape?: React.ReactNode
  // 'larga' para conteúdos largos (ex.: tabelas com vários campos editáveis)
  largura?: 'normal' | 'larga'
  // false: clique no fundo escuro não fecha (evita perder um formulário em preenchimento)
  fecharAoClicarFora?: boolean
}) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) onClose() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [open, onClose])

  // Focus trap: role="dialog"/aria-modal="true" pede que o Tab nunca escape
  // pro conteúdo por trás do overlay enquanto aberto — sem isso, tabular a
  // partir do último campo (ou Shift+Tab a partir do primeiro) levava o
  // foco pra fora do drawer, pro resto da página escondida atrás dele.
  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const focaveis = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(el => el.offsetParent !== null)
      if (focaveis.length === 0) { e.preventDefault(); return }
      const primeiro = focaveis[0]
      const ultimo = focaveis[focaveis.length - 1]
      const ativoDentro = dialog.contains(document.activeElement)
      if (e.shiftKey) {
        if (!ativoDentro || document.activeElement === primeiro) { e.preventDefault(); ultimo.focus() }
      } else {
        if (!ativoDentro || document.activeElement === ultimo) { e.preventDefault(); primeiro.focus() }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  // Portal no body: um ancestral com `transform` (ex.: o card arrastável dos
  // avisos de login) vira o "containing block" dos `fixed` filhos e o drawer
  // aparecia pequeno e deslocado.
  return createPortal(
    <>
      <div onClick={fecharAoClicarFora ? onClose : undefined}
        style={{ pointerEvents: open ? 'auto' : 'none', opacity: open ? 1 : 0 }}
        className="fixed inset-0 bg-black/60 z-[100] transition-opacity duration-300" />

      <div ref={dialogRef} role="dialog" aria-modal="true"
        style={{
          visibility: open ? 'visible' : 'hidden',
          pointerEvents: open ? 'auto' : 'none',
        }}
        className={`fixed top-0 h-full z-[101]
          bg-[#1a1f2e] border-r border-white/10 flex flex-col transition-all duration-300
          left-0 w-full ${largura === 'larga' ? 'md:w-[min(840px,calc(100vw-220px))]' : 'md:w-[min(460px,calc(100vw-220px))]'}
          ${open ? 'translate-x-0 md:left-[220px]' : '-translate-x-full md:left-[-600px] md:translate-x-0'}`}>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 flex-shrink-0">
          <div>
            <p className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>{titulo}</p>
            {subtitulo && <p className="text-[15px] mt-0.5" style={{ color: '#8b92a8' }}>{subtitulo}</p>}
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center
              transition-all hover:border-white/30"
            style={{ color: '#8b92a8' }}>
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#2a3045 transparent' }}>
          {children}
        </div>

        {/* Rodapé */}
        {rodape && (
          <div className="px-5 py-4 border-t border-white/10 flex gap-2 flex-shrink-0">
            {rodape}
          </div>
        )}
      </div>
    </>,
    document.body,
  )
}

// ── ColorPicker ───────────────────────────────────────────────
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [expandido, setExpandido] = useState(false)
  const [hexInput,  setHexInput]  = useState(value)
  const [hexValido, setHexValido] = useState(true)

  useEffect(() => { setHexInput(value) }, [value])

  const isHex = (h: string) => /^#[0-9A-Fa-f]{6}$/.test(h)
  const pick  = (c: string) => { onChange(c); setHexInput(c); setHexValido(true) }
  const lista = expandido ? CORES_ALL : CORES_SM

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-9 gap-1">
        {lista.map(c => (
          <button key={c} onClick={() => pick(c)} title={c}
            style={{
              background: c,
              borderColor: c.toLowerCase() === value.toLowerCase() ? '#fff' : 'transparent',
              transform:   c.toLowerCase() === value.toLowerCase() ? 'scale(1.12)' : 'scale(1)',
            }}
            className="w-8 h-8 rounded-lg border-2 flex items-center justify-center transition-transform hover:scale-110">
            {c.toLowerCase() === value.toLowerCase() && <Check size={11} className="text-white drop-shadow-md" />}
          </button>
        ))}
        <button onClick={() => setExpandido(e => !e)}
          className="w-8 h-8 rounded-lg border border-dashed border-white/20 flex items-center justify-center
            text-[14px] font-bold transition-all hover:border-white/40"
          style={{ color: '#8b92a8' }}>
          {expandido ? '▲' : '···'}
        </button>
      </div>
      <div className="flex items-center gap-2">
        <input type="color" value={isHex(hexInput) ? hexInput : '#000000'} onChange={e => pick(e.target.value)}
          className="w-8 h-8 rounded-lg border border-white/10 cursor-pointer p-0.5 bg-[#252d42]" />
        <input type="text" value={hexInput} maxLength={7} placeholder="#000000"
          onChange={e => {
            setHexInput(e.target.value)
            if (isHex(e.target.value)) { setHexValido(true); onChange(e.target.value) }
            else setHexValido(false)
          }}
          style={{ borderColor: hexValido ? 'rgba(255,255,255,0.1)' : '#f87171', color: '#e8eaf0' }}
          className="flex-1 bg-[#252d42] border rounded-lg px-2.5 py-1.5
            text-[16px] font-mono outline-none focus:border-av-green transition-colors" />
        <div className="w-7 h-7 rounded-full border-2 border-white/10 flex-shrink-0"
          style={{ background: isHex(hexInput) ? hexInput : '#2d3436' }} />
      </div>
    </div>
  )
}


// Nome de cada ícone para exibir no tooltip (title)
const ICONE_NOME: Record<string, string> = {
  '🏠':'Casa','🏢':'Prédio','🏡':'Casa com jardim','🔑':'Chave','💡':'Energia elétrica',
  '⚡':'Eletricidade','💧':'Água','🔧':'Manutenção','🔨':'Obra/reforma','📦':'Caixa/mudança',
  '🧹':'Limpeza','🪴':'Plantas','🛋':'Mobília','🛏':'Cama/quarto','🚿':'Chuveiro/banho','🪣':'Faxina',
  '🛁':'Banheira/hidro','🪞':'Espelho','🚪':'Porta/entrada','🪟':'Janela','🪑':'Cadeira/sala',
  '🧺':'Lavanderia/cesto','🧼':'Sabão/higiene','🧽':'Esponja/limpeza',
  '🍔':'Hambúrguer','🍕':'Pizza','🍣':'Sushi','🍜':'Macarrão','🥗':'Salada','🥐':'Padaria',
  '🛒':'Supermercado','🍳':'Cozinha','🥩':'Carne','🍷':'Vinho','🍺':'Cerveja','☕':'Café',
  '🎂':'Bolo/aniversário','🍦':'Sorvete','🧃':'Suco','🥦':'Verduras',
  '🚗':'Carro','🚕':'Táxi/Uber','🚌':'Ônibus','🛵':'Moto','⛽':'Combustível',
  '✈️':'Avião/viagem','🚲':'Bicicleta','🚂':'Trem/metrô','🛻':'Caminhonete',
  '🚁':'Helicóptero','⛵':'Barco','🧳':'Mala/viagem','🎫':'Passagem/ingresso',
  '🗺':'Mapa','🅿️':'Estacionamento','🚀':'Especial',
  '💊':'Remédio','🩺':'Médico','🏥':'Hospital','💉':'Vacina','🩹':'Curativo',
  '🦷':'Dentista','👓':'Óculos','🧬':'Exame/laboratório','🏋':'Academia',
  '🧘':'Yoga/meditação','🚴':'Ciclismo','🏊':'Natação','😴':'Sono/descanso',
  '🧖':'Estética/spa','💆':'Massagem','🌡':'Temperatura/febre',
  '📚':'Livros/estudo','🎓':'Faculdade/curso','✏️':'Escola','🖊':'Escrita',
  '📖':'Leitura','🏫':'Escola/colégio','💼':'Trabalho','🗂':'Arquivos',
  '💻':'Computador/notebook','📱':'Celular/plano','🖥':'Desktop','📡':'Internet',
  '🔬':'Ciência/pesquisa','📠':'Fax','🖨':'Impressora','⌨️':'Teclado',
  '💰':'Dinheiro/renda','💳':'Cartão de crédito','💵':'Cédulas','📈':'Investimento',
  '📊':'Relatório/análise','🏦':'Banco','💎':'Joias/luxo','🪙':'Moeda',
  '🤑':'Lucro/ganho','💸':'Gasto/despesa','🏧':'Caixa eletrônico','📉':'Queda/perda',
  '🧾':'Nota fiscal/recibo','💹':'Câmbio','🔐':'Seguro/cofre','📑':'Documento',
  '🎮':'Videogame','🎵':'Música','🎬':'Cinema/streaming','🎨':'Arte/hobby',
  '🎯':'Meta/objetivo','⚽':'Futebol','🎾':'Tênis','🏖':'Praia/férias',
  '🎤':'Karaokê/show','🎧':'Fone/podcast','📺':'TV/streaming','📻':'Rádio',
  '🎭':'Teatro','🎪':'Evento','🏄':'Surf/lazer','🎻':'Instrumento musical',
  '👕':'Roupa/camiseta','👟':'Tênis/calçado','👗':'Vestido/moda','👔':'Camisa social',
  '🕶':'Óculos de sol','💍':'Joia/aliança','👜':'Bolsa','💄':'Maquiagem/beleza',
  '🧴':'Skincare/creme','💅':'Manicure','🧣':'Cachecol/acessório','🧤':'Luvas',
  '👠':'Salto alto','🛍':'Compras/shopping','🎩':'Chapéu','🧢':'Boné',
  '👶':'Bebê/filho','🧒':'Criança','👧':'Filha','👦':'Filho','🐶':'Cachorro/pet',
  '🐱':'Gato/pet','🐾':'Pet/veterinário','🌱':'Jardim/planta','🌻':'Flores',
  '🌿':'Natureza','👨':'Adulto','👩':'Adulta',
  '👴':'Idoso','👵':'Idosa','🤝':'Acordos/parcerias',
  '☎️':'Telefone fixo','📞':'Telefone/ligação',
  '🔔':'Assinatura/alerta','📧':'E-mail/serviço','📮':'Correios','🗓':'Agenda/mensalidade',
  '📅':'Data/vencimento','⏰':'Prazo/alarme','🔄':'Recorrente/transferência',
  '📋':'Fatura/lista','📌':'Fixo/importante','🏷':'Etiqueta/preço',
  '🔏':'Seguro/privado','🗃':'Arquivo','📣':'Comunicação',
  '🔁':'Repetição/recorrente','💬':'Comunicação',
}

// ── IconPicker ────────────────────────────────────────────────
// Mapa de palavras-chave para busca por nome
const ICONE_TAGS: Record<string, string[]> = {
  // Moradia
  '🏠': ['casa','moradia','lar','aluguel','imovel','home'],
  '🏢': ['predio','apartamento','condominio','empresa'],
  '🔑': ['chave','aluguel','acesso','imovel'],
  '🛋': ['sofa','sala','movel','decoracao'],
  '🛏': ['cama','quarto','dormir','travesseiro'],
  '🚿': ['banho','chuveiro','agua'],
  '🪴': ['planta','jardim','natureza'],
  '🧹': ['limpeza','faxina','diarista'],
  '🛁': ['banheira','banho','hidro','spa','toalha'],
  '🪞': ['espelho','banheiro','quarto','reflexo'],
  '🚪': ['porta','entrada','acesso','casa'],
  '🪟': ['janela','ventilacao','quarto','casa'],
  '🪑': ['cadeira','sala','movel','mesa','escritorio'],
  '🧺': ['cesto','roupa','lavanderia','lavar','toalha','roupas'],
  '🧼': ['sabao','higiene','limpeza','banho','detergente'],
  '🧽': ['esponja','limpeza','louca','cozinha','esfregao'],
  '💡': ['luz','energia','eletricidade','conta de luz'],
  '⚡': ['energia','eletricidade','luz','choque'],
  '💧': ['agua','conta de agua','hidraulica'],
  '🔧': ['manutencao','reparo','conserto','ferramenta'],
  '🔨': ['obra','reforma','construcao'],
  '🛠': ['ferramenta','conserto','manutencao'],
  '🪣': ['limpeza','balde','faxina'],
  '📦': ['caixa','mudanca','entrega','pacote'],
  // Alimentação
  '🍔': ['hamburguer','lanche','fast food','alimentacao'],
  '🍕': ['pizza','alimentacao','jantar'],
  '🍣': ['sushi','japones','alimentacao'],
  '🍜': ['macarrao','massa','sopa','alimentacao'],
  '🥗': ['salada','dieta','saudavel'],
  '🥐': ['padaria','pao','cafe da manha'],
  '🛒': ['mercado','supermercado','compras','feira'],
  '🍳': ['cozinha','ovo','frigideira','refeicao'],
  '🥩': ['carne','churrasco','acougue'],
  '🥦': ['verdura','legume','feira','saude'],
  '🍷': ['vinho','bebida','restaurante'],
  '🍺': ['cerveja','bebida','bar'],
  '☕': ['cafe','cafeteria','manha'],
  '🧃': ['suco','bebida','crianca'],
  // Transporte
  '🚗': ['carro','automovel','transporte'],
  '🚕': ['taxi','uber','99','transporte'],
  '🚌': ['onibus','transporte publico','metro'],
  '🛵': ['moto','motocicleta','delivery'],
  '⛽': ['gasolina','combustivel','posto','etanol'],
  '✈️': ['aviao','viagem','passagem','voo'],
  '🚲': ['bicicleta','bike','ciclismo'],
  '🚂': ['trem','metro','transporte'],
  '🛻': ['caminhonete','pickup','veiculo'],
  '🏍': ['moto','motocicleta','veloz'],
  '🧳': ['viagem','mala','turismo'],
  '🎫': ['passagem','ingresso','bilhete'],
  // Saúde
  '💊': ['remedio','medicamento','farmacia','saude'],
  '🩺': ['medico','consulta','clinica','saude'],
  '🏥': ['hospital','emergencia','saude'],
  '💉': ['vacina','injecao','exame'],
  '🩹': ['curativo','ferimento','primeiros socorros'],
  '🦷': ['dentista','odontologia','dente'],
  '👓': ['oculos','otica','visao'],
  '🏋': ['academia','musculacao','ginastica'],
  '🧘': ['yoga','pilates','meditacao'],
  '🚴': ['ciclismo','bicicleta','exercicio'],
  '🏊': ['natacao','piscina','exercicio'],
  '😴': ['sono','descanso'],
  '🧖': ['estetica','spa','beleza'],
  '💆': ['massagem','relaxamento','spa'],
  // Educação & Trabalho
  '📚': ['livro','estudo','educacao','leitura'],
  '🎓': ['faculdade','curso','formatura','escola'],
  '✏️': ['lapis','escola','estudo','escrita'],
  '🖊': ['caneta','escrita','assinatura'],
  '📖': ['livro','leitura','estudo'],
  '🏫': ['escola','colegio','educacao'],
  '💼': ['trabalho','emprego','salario','negocios'],
  '🗂': ['arquivos','organizacao','pastas'],
  '💻': ['computador','notebook','tecnologia','home office'],
  '📱': ['celular','smartphone','telefone','plano'],
  '🖥': ['computador','desktop','monitor'],
  '📡': ['internet','sinal','provedor'],
  // Finanças
  '💰': ['dinheiro','renda','receita','salario'],
  '💳': ['cartao','credito','debito'],
  '💵': ['nota','dinheiro','renda','saque'],
  '📈': ['investimento','bolsa','crescimento','rendimento'],
  '📊': ['grafico','relatorio','analise','resultado'],
  '🏦': ['banco','financeiro','conta','agencia'],
  '💎': ['joia','luxo','precioso','valor'],
  '🪙': ['moeda','dinheiro','troco'],
  '🤑': ['dinheiro','lucro','ganho'],
  '💸': ['gasto','despesa','saida'],
  '🏧': ['caixa eletronico','saque','banco'],
  '📉': ['queda','perda','prejuizo'],
  '🧾': ['recibo','nota fiscal','comprovante'],
  '💹': ['cambio','dolar','investimento'],
  // Lazer
  '🎮': ['jogo','game','videogame','entretenimento'],
  '🎵': ['musica','show','streaming','spotify'],
  '🎬': ['filme','cinema','streaming','netflix'],
  '🎨': ['arte','hobby','criatividade'],
  '🎯': ['meta','objetivo','esporte'],
  '⚽': ['futebol','esporte','bola'],
  '🎾': ['tenis','quadra','esporte'],
  '🏖': ['praia','ferias','viagem','lazer'],
  '🎪': ['circo','evento','show'],
  '🎤': ['karaoke','musica','show'],
  '🎧': ['fone','musica','podcast'],
  '📺': ['televisao','tv','streaming'],
  // Vestuário & Beleza
  '👕': ['roupa','camiseta','vestuario'],
  '👟': ['tenis','sapato','calcado'],
  '👗': ['vestido','roupa','moda'],
  '👔': ['camisa','trabalho','social'],
  '🕶': ['oculos de sol','acessorio'],
  '💍': ['joia','anel','alianca'],
  '👜': ['bolsa','acessorio','moda'],
  '💄': ['maquiagem','beleza','cosmeticos'],
  '🧴': ['creme','skincare','beleza'],
  '💅': ['unhas','manicure','estetica'],
  '🛍': ['compras','shopping','sacola'],
  // Família & Pets
  '👶': ['bebe','filho','crianca'],
  '🧒': ['crianca','filho','escola'],
  '🐶': ['cachorro','pet','animal'],
  '🐱': ['gato','pet','animal'],
  '🐾': ['pet','animal','veterinario'],
  '🌱': ['jardim','planta','natureza'],
  '🌻': ['flor','jardim','decoracao'],
  '🏡': ['casa','sitio','chacara'],
  // Serviços & Assinaturas
  '☎️': ['telefone','fixo','residencial','discagem','linha'],
  '📞': ['telefone','ligacao','chamada','fone'],
  '🔔': ['notificacao','assinatura','alerta'],
  '📧': ['email','servico','comunicacao'],
  '🗓': ['agenda','data','parcela','mensalidade'],
  '📅': ['data','vencimento','prazo'],
  '⏰': ['alarme','prazo','hora'],
  '🔄': ['recorrente','transferencia','mensal'],
  '📋': ['lista','documento','fatura'],
  '📌': ['importante','fixo','marcado'],
  '🏷': ['etiqueta','preco','tag'],
  '🔐': ['seguro','protecao','cofre'],
}

function normalizar(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export function IconPicker({ value, onChange }: { value: string; onChange: (ic: string) => void }) {
  const [expandido,  setExpandido]  = useState(false)
  const [busca,      setBusca]      = useState('')
  const [manual,     setManual]     = useState('')

  const buscaNorm = normalizar(busca.trim())

  const listaFiltrada = buscaNorm
    ? ICONES_ALL.filter(ic => {
        const tags = ICONE_TAGS[ic] ?? []
        return tags.some(t => normalizar(t).includes(buscaNorm)) ||
               normalizar(ic).includes(buscaNorm)
      })
    : expandido ? ICONES_ALL : ICONES_SM

  const handleManual = (v: string) => {
    setManual(v)
    // Pega o primeiro emoji do texto digitado
    const match = [...v].find(c => c.codePointAt(0)! > 127)
    if (match) { onChange(match); setManual('') }
  }

  return (
    <div className="space-y-2">
      {/* Campo de busca */}
      <input
        value={busca}
        onChange={e => setBusca(e.target.value)}
        placeholder="Buscar por nome: casa, carro, saúde..."
        className="w-full bg-[#252d42] border border-white/10 rounded-lg px-2.5 py-1.5
          text-[16px] outline-none focus:border-av-green transition-colors placeholder:text-white/30"
        style={{ color: '#e8eaf0' }}
      />

      {/* Grade de ícones */}
      <div className="grid grid-cols-9 gap-1">
        {listaFiltrada.map(ic => (
          <button key={ic} onClick={() => { onChange(ic); setBusca('') }}
            title={ICONE_NOME[ic] ?? ic}
            className={`w-8 h-8 rounded-lg text-[19px] flex items-center justify-center border transition-all
              ${ic === value ? 'border-av-green bg-av-green/10' : 'border-white/10 hover:border-white/25 bg-[#252d42]'}`}>
            {ic}
          </button>
        ))}
        {!buscaNorm && (
          <button onClick={() => setExpandido(e => !e)}
            className="w-8 h-8 rounded-lg border border-dashed border-white/20 flex items-center justify-center
              text-[14px] font-bold transition-all hover:border-white/40"
            style={{ color: '#8b92a8' }}>
            {expandido ? '▲' : '···'}
          </button>
        )}
        {buscaNorm && listaFiltrada.length === 0 && (
          <div className="col-span-9 text-[15px] py-2 text-center" style={{ color: '#8b92a8' }}>
            Nenhum ícone encontrado
          </div>
        )}
      </div>

      {/* Campo para colar emoji manualmente */}
      <div className="flex items-center gap-2">
        <input
          value={manual}
          onChange={e => handleManual(e.target.value)}
          placeholder="Cole um emoji aqui  🔍"
          className="flex-1 bg-[#252d42] border border-white/10 rounded-lg px-2.5 py-1.5
            text-[17px] outline-none focus:border-av-green transition-colors placeholder:text-white/30"
          style={{ color: '#e8eaf0' }}
        />
        {value && (
          <div className="w-8 h-8 rounded-lg border border-av-green bg-av-green/10
            flex items-center justify-center text-[22px] flex-shrink-0">
            {value}
          </div>
        )}
      </div>

      {/* Dica para buscar emojis novos */}
      <p className="text-[14px]" style={{ color: '#8b92a8' }}>
        Não encontrou?{' '}
        <a href="https://emojipedia.org" target="_blank" rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-av-green transition-colors"
          style={{ color: '#4da6ff' }}>
          Busque em emojipedia.org
        </a>
        {' '}e cole no campo acima.
      </p>
    </div>
  )
}


// ── SearchableSelect ─────────────────────────────────────────
// Dropdown com campo de busca e navegação por teclado completa.
// Tab/Enter/Space: abre | Setas: navega | Enter: seleciona | Escape: fecha
export function SearchableSelect({ opcoes, value, onChange, placeholder = 'Selecione...', className = '' }: {
  opcoes: { id: string; label: string; sublabel?: string; icone?: string; idPai?: string }[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  className?: string
}) {
  const [busca,    setBusca]    = useState('')
  const [aberto,   setAberto]   = useState(false)
  const [focusIdx, setFocusIdx] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef     = useRef<HTMLInputElement>(null)
  const listRef      = useRef<HTMLDivElement>(null)

  // Busca: casa em label ou sublabel. Ao digitar o nome do pai, suas filhas
  // entram porque o sublabel da filha é o nome do pai. Ao digitar uma filha,
  // o pai é incluído como cabeçalho de contexto (mesmo sem casar diretamente).
  const filtradas = (() => {
    if (!busca) return opcoes
    const q = busca.toLowerCase()
    const matchDireto = opcoes.filter(o =>
      o.label.toLowerCase().includes(q) ||
      (o.sublabel ?? '').toLowerCase().includes(q)
    )
    const matchIds = new Set(matchDireto.map(o => o.id))
    // Inclui pais cujos filhos casaram (mantém contexto visual)
    const paisExtras = opcoes.filter(p =>
      !matchIds.has(p.id) &&
      !p.idPai &&
      opcoes.some(f => f.idPai === p.id && matchIds.has(f.id))
    )
    paisExtras.forEach(p => matchIds.add(p.id))
    // Preserva a ordem original (pai → filhos)
    return opcoes.filter(o => matchIds.has(o.id))
  })()

  const selecionada = opcoes.find(o => o.id === value)
  const idsNaLista  = new Set(filtradas.map(o => o.id))

  // Fecha ao clicar fora
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false); setBusca(''); setFocusIdx(-1)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  // Scroll automático para item focado
  useEffect(() => {
    if (focusIdx >= 0 && listRef.current) {
      const item = listRef.current.children[focusIdx] as HTMLElement
      item?.scrollIntoView({ block: 'nearest' })
    }
  }, [focusIdx])

  function abrir() { setAberto(true); setBusca(''); setFocusIdx(-1); if (!ehTelaDeToque()) setTimeout(() => inputRef.current?.focus(), 0) }
  function fechar() { setAberto(false); setBusca(''); setFocusIdx(-1) }
  function selecionar(id: string) { onChange(id); fechar() }

  function onKeyDownBotao(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); abrir() }
    // Digitar uma letra abre o dropdown e inicia a busca diretamente
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      setAberto(true)
      setBusca(e.key)
      setFocusIdx(0)
      setTimeout(() => { inputRef.current?.focus() }, 0)
    }
  }

  function onKeyDownInput(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { fechar(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocusIdx(i => Math.min(i + 1, filtradas.length - 1)) }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setFocusIdx(i => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && focusIdx >= 0) { e.preventDefault(); selecionar(filtradas[focusIdx].id) }
    if (e.key === 'Tab') fechar()
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        tabIndex={0}
        onClick={() => aberto ? fechar() : abrir()}
        onKeyDown={onKeyDownBotao}
        className={`w-full flex items-center justify-between bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green transition-colors ${className}`}
        style={{ color: selecionada?.id ? '#e8eaf0' : '#ffffff50' }}
      >
        <span className="truncate">
          {selecionada
            ? `${selecionada.icone ?? ''} ${selecionada.label}`.trim()
            : placeholder}
        </span>
        <span className="ml-2 flex-shrink-0" style={{ color: '#8b92a8', fontSize: fonte(14) }}>{aberto ? '▴' : '▾'}</span>
      </button>

      {aberto && (
        <div className="absolute z-50 w-full mt-1 bg-[#1a1f2e] border border-white/10 rounded-lg shadow-xl overflow-hidden">
          <input
            ref={inputRef}
            value={busca}
            onChange={e => { setBusca(e.target.value); setFocusIdx(0) }}
            onKeyDown={onKeyDownInput}
            placeholder="Buscar..."
            className="w-full bg-[#252d42] border-b border-white/10 px-3 py-2 text-[16px] outline-none placeholder:text-white/30"
            style={{ color: '#e8eaf0' }}
          />
          <div ref={listRef} className="max-h-52 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#2a3045 transparent' }}>
            {filtradas.map((op, idx) => {
              // Filho: tem idPai (preferencial) ou sublabel.
              const isFilho   = !!op.idPai || !!op.sublabel
              // Pai = só destaca em negrito quando há ao menos uma filha cadastrada
              // (em listas planas como contas, todas as opções ficam regulares).
              const isPai     = !isFilho && op.id !== '' && opcoes.some(o => o.idPai === op.id)
              // Mostra o nome do pai entre parênteses só quando ele NÃO está
              // visível na lista filtrada (ex.: busca por nome de filha apenas).
              const paiNaLista = isFilho && op.idPai ? idsNaLista.has(op.idPai) : false
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => selecionar(op.id)}
                  className="w-full text-left px-3 py-2 text-[16px] transition-colors"
                  style={{
                    color: op.id === value ? '#00c896' : op.id === '' ? '#ffffff50' : '#e8eaf0',
                    background: idx === focusIdx ? 'rgba(255,255,255,0.07)' : 'transparent',
                    paddingLeft: isFilho ? '24px' : undefined,
                    fontWeight: isPai ? 600 : 400,
                  }}
                >
                  <span>{op.icone ? `${op.icone} ` : ''}{op.label}</span>
                  {isFilho && !paiNaLista && op.sublabel && (
                    <span className="ml-1 text-[14px]" style={{ color: '#8b92a8' }}>({op.sublabel})</span>
                  )}
                </button>
              )
            })}
            {filtradas.length === 0 && (
              <p className="px-3 py-2 text-[16px]" style={{ color: '#8b92a8' }}>Nenhum resultado</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Field ─────────────────────────────────────────────────────
export function Field({ label, children, ...rest }: { label: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className="space-y-1.5" {...rest}>
      <p className="text-[15px] font-semibold uppercase tracking-wide" style={{ color: '#8b92a8' }}>{label}</p>
      {children}
    </div>
  )
}

// ── Input ─────────────────────────────────────────────────────
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input(props, ref) {
    return (
      <input {...props} ref={ref}
        style={{ color: '#e8eaf0', ...props.style }}
        className={`w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2
          text-[17px] outline-none focus:border-av-green transition-colors
          placeholder:text-white/30 ${props.className ?? ''}`} />
    )
  }
)

// ── InputMoeda ────────────────────────────────────────────────
// Campo de valor em R$ formatado. `type="number"` não aceita "R$"/pontos de
// milhar (o navegador só permite dígitos e ponto decimal), então isto é um
// input de TEXTO com um buffer local: enquanto o campo está focado mostra o
// que o usuário está digitando (sem reformatar a cada tecla — evitaria bugs
// de cursor pulando de posição); ao perder o foco, reformata em R$. A fonte
// da verdade continua sendo `value`/`onChange` (number | null), como um
// input controlado normal.
export function InputMoeda({ value, onChange, className, ...rest }: {
  value: number | null
  onChange: (v: number | null) => void
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const [focado, setFocado] = useState(false)
  const [bruto,  setBruto]  = useState('')

  const exibido = focado ? bruto : (value != null ? formatBRL(value) : '')

  return (
    <Input {...rest} type="text" inputMode="decimal" value={exibido} className={className}
      onFocus={(e) => {
        setFocado(true)
        setBruto(value != null ? String(value).replace('.', ',') : '')
        rest.onFocus?.(e)
      }}
      onBlur={(e) => { setFocado(false); rest.onBlur?.(e) }}
      onChange={(e) => {
        const v = e.target.value
        setBruto(v)
        onChange(v.trim() === '' ? null : parsearValorBR(v))
      }} />
  )
}

// ── SelectDark ────────────────────────────────────────────────
// Apesar do nome histórico, segue o tema ativo: usa tokens semânticos
// (--bg-input, --bg-elevated, --text-primary, --border-subtle).
//
// Implementado sobre @radix-ui/react-select em vez de um <select> nativo:
// o popup nativo é desenhado pelo SO, fora do nosso CSS, e só respeita
// `background`/`color` por <option> de forma parcial — no Windows, a linha
// sob hover/destaque leva o realce do próprio SO por cima, e a cor do texto
// que a gente força via `style` inline pode ficar ilegível (achado real:
// "Investimento" invisível no <select> de Tipo de conta). Com Radix o popup
// é nosso, então isso deixa de poder acontecer.
//
// API pública idêntica à do <select> nativo (value/onChange/children como
// <option>) de propósito — são ~40 pontos de uso espalhados pelo app, e
// manter a mesma interface evita precisar tocar em nenhum deles.
const SELECT_VALOR_VAZIO = '__selectdark_vazio__' // Select.Item do Radix não aceita value=""

interface OpcaoSelectDark { value: string; label: React.ReactNode; disabled?: boolean }

function opcoesDeChildren(children: React.ReactNode): OpcaoSelectDark[] {
  const out: OpcaoSelectDark[] = []
  Children.forEach(children, child => {
    if (!isValidElement(child) || child.type !== 'option') return
    const p = child.props as React.OptionHTMLAttributes<HTMLOptionElement>
    out.push({ value: p.value == null ? '' : String(p.value), label: p.children, disabled: p.disabled })
  })
  return out
}

export function SelectDark(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const opcoes = opcoesDeChildren(props.children)
  const valorAtual = props.value == null ? '' : String(props.value)
  const opcaoAtual = opcoes.find(o => o.value === valorAtual)

  return (
    <RadixSelect.Root
      value={valorAtual === '' ? SELECT_VALOR_VAZIO : valorAtual}
      onValueChange={v => {
        const valorReal = v === SELECT_VALOR_VAZIO ? '' : v
        props.onChange?.({ target: { value: valorReal } } as unknown as React.ChangeEvent<HTMLSelectElement>)
      }}
      disabled={props.disabled}
    >
      <RadixSelect.Trigger
        className={`w-full border rounded-lg px-3 py-2 text-[17px] outline-none
          focus:border-av-green transition-colors cursor-pointer
          flex items-center justify-between gap-2 text-left
          disabled:opacity-50 disabled:cursor-not-allowed
          ${props.className ?? ''}`}
        style={{
          background:  'var(--bg-input)',
          color:       'var(--text-primary)',
          borderColor: 'var(--border-subtle)',
          ...props.style,
        }}
      >
        <RadixSelect.Value>{opcaoAtual?.label}</RadixSelect.Value>
        <RadixSelect.Icon>
          <ChevronDown size={16} className="opacity-50 flex-shrink-0" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="overflow-hidden rounded-lg border shadow-2xl z-[210]"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <RadixSelect.Viewport className="p-1 max-h-[300px]">
            {opcoes.map(o => (
              <RadixSelect.Item
                key={o.value || SELECT_VALOR_VAZIO}
                value={o.value === '' ? SELECT_VALOR_VAZIO : o.value}
                disabled={o.disabled}
                className="relative flex items-center gap-2 rounded-md pl-7 pr-3 py-2 text-[15px] outline-none
                  cursor-pointer select-none
                  data-[highlighted]:bg-av-green/15
                  data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed"
                style={{ color: 'var(--text-primary)' }}
              >
                <RadixSelect.ItemIndicator className="absolute left-2 inline-flex items-center">
                  <Check size={14} className="text-av-green" />
                </RadixSelect.ItemIndicator>
                <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  )
}

// ── Toggle ────────────────────────────────────────────────────
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  const toggle = () => onChange(!checked)
  return (
    <div className="flex items-center gap-2.5">
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={toggle}
        className={`w-11 h-6 rounded-full relative transition-colors flex-shrink-0
          outline-none focus:ring-1 focus:ring-av-green/50 ${checked ? 'bg-av-green' : 'bg-white/10'}`}>
        <span className="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all"
          style={{ left: checked ? '22px' : '2px' }} />
      </button>
      {label && (
        // `<span>` clicável, de propósito NÃO focável — o switch acima já é
        // o único ponto de parada do Tab pro controle (com aria-label
        // pegando este texto como nome acessível); um `<button>` aqui
        // duplicava a parada de Tab pro mesmo controle lógico.
        <span onClick={toggle}
          className="text-[16px] cursor-pointer"
          style={{ color: '#8b92a8' }}>
          {label}
        </span>
      )}
    </div>
  )
}

// ── PreviewBadge ──────────────────────────────────────────────
export function PreviewBadge({ icone, label, cor }: { icone: string; label: string; cor: string }) {
  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[17px] font-semibold"
      style={{ background: `${cor}22`, color: cor }}>
      <span>{icone || '●'}</span>
      <span>{label || '—'}</span>
    </div>
  )
}

// ── BtnSalvar ─────────────────────────────────────────────────
export function BtnSalvar({ editando, onClick, salvando, labelSalvar = 'Salvar', labelEditar = 'Atualizar' }: {
  editando: boolean; onClick: () => void; salvando?: boolean; labelSalvar?: string; labelEditar?: string
}) {
  return (
    <button onClick={onClick} disabled={salvando}
      className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg
        text-[16px] font-semibold transition-all disabled:opacity-50
        ${editando ? 'bg-[#7F77DD] hover:bg-[#6c64cc]' : 'bg-av-green hover:bg-av-green/90'}`}
      style={{ color: editando ? '#fff' : '#0a0f1a' }}>
      <Check size={13} />
      {salvando ? 'Salvando...' : editando ? labelEditar : labelSalvar}
    </button>
  )
}

// ── BtnCancelar ───────────────────────────────────────────────
export function BtnCancelar({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="px-4 py-2.5 rounded-lg border border-white/10 text-[16px] font-semibold
        transition-all hover:border-white/20"
      style={{ color: '#8b92a8' }}>
      Cancelar
    </button>
  )
}

// ── Segmented ─────────────────────────────────────────────────
// Navegação: Tab foca o grupo, ← → muda a opção selecionada
export function Segmented({ opcoes, value, onChange, autoFocus, barra }: {
  opcoes: { value: string; label: string }[]
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
  /** Em barra de filtros: altura dos demais controles e rótulos em uma linha. */
  barra?: boolean
}) {
  const idx = opcoes.findIndex(o => o.value === value)

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight') { e.preventDefault(); onChange(opcoes[Math.min(idx + 1, opcoes.length - 1)].value) }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); onChange(opcoes[Math.max(idx - 1, 0)].value) }
  }

  return (
    <div
      tabIndex={0}
      autoFocus={autoFocus}
      onKeyDown={onKeyDown}
      className={`flex bg-[#252d42] border border-white/10 rounded-lg overflow-hidden outline-none focus:ring-1 focus:ring-av-green/50 ${barra ? 'h-9 w-full sm:w-auto' : ''}`}
    >
      {opcoes.map(o => (
        <button key={o.value}
          tabIndex={-1}
          onClick={() => onChange(o.value)}
          className={`flex-1 font-semibold transition-all ${barra ? 'px-3 text-[14px] whitespace-nowrap' : 'py-2 text-[15px]'}`}
          style={{
            background: o.value === value ? 'rgba(0,200,150,0.15)' : 'transparent',
            color: o.value === value ? '#00c896' : '#8b92a8',
          }}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ── Toast ─────────────────────────────────────────────────────
export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null
  return (
    <div className="mb-4 px-4 py-2.5 bg-av-green/10 border border-av-green/30 text-[16px] font-semibold rounded-lg"
      style={{ color: '#00c896' }}>
      {msg}
    </div>
  )
}

// ── LogoAtivo ─────────────────────────────────────────────────
// Logo/ícone oficial de um ativo de investimento (URL vinda da brapi).
// Sem URL ou se a imagem falhar ao carregar → não renderiza nada (só some,
// mantendo o ticker/nome ao lado). Fundo claro p/ logos com transparência.
// FII sempre sem logo: a brapi não mantém logo real pra fundo imobiliário
// (é 404 pra quase todos) — MAS pra alguns tickers (achado real: MANA11)
// devolve, em vez de 404, um SVG genérico de placeholder ("esboço" de ícone
// sem relação com o fundo) que carrega com sucesso e passava a aparecer
// sozinho, inconsistente com os demais FIIs (que corretamente não mostram
// nada). Bloqueado aqui, não em cada tela que usa o componente.
export function LogoAtivo({ url, size = 18, tipoAtivo }: { url?: string | null; size?: number; tipoAtivo?: TipoAtivoInvestimento }) {
  const [erro, setErro] = useState(false)
  if (!url || erro || tipoAtivo === 'FII') return null
  return (
    <img src={url} alt="" width={size} height={size} loading="lazy" onError={() => setErro(true)}
      className="rounded-sm bg-white/90 object-contain shrink-0" style={{ width: size, height: size }} />
  )
}

// ── ModalExcluir ──────────────────────────────────────────────
export function ModalExcluir({ nome, mensagem, onConfirmar, onCancelar, salvando }: {
  nome: string; mensagem?: string
  onConfirmar: () => void; onCancelar: () => void; salvando: boolean
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label={`Excluir "${nome}"`}
      className="fixed inset-0 z-[200] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onCancelar} />
      <div className="relative bg-[#1a1f2e] border border-white/10 rounded-2xl shadow-xl w-full max-w-sm mx-4 p-5">
        <p className="text-[18px] font-semibold mb-1" style={{ color: '#e8eaf0' }}>Excluir "{nome}"?</p>
        <p className="text-[16px] mb-5" style={{ color: '#8b92a8' }}>
          {mensagem ?? 'Esta ação não pode ser desfeita.'}
        </p>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancelar}
            className="px-4 py-2 text-[16px] border border-white/10 rounded-lg transition-all hover:border-white/20"
            style={{ color: '#8b92a8' }}>
            Cancelar
          </button>
          <button onClick={onConfirmar} disabled={salvando}
            className="px-4 py-2 text-[16px] font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600 disabled:opacity-50 transition-colors">
            {salvando ? 'Excluindo...' : 'Excluir'}
          </button>
        </div>
      </div>
    </div>
  )
}
