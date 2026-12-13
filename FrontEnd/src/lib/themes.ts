// src/lib/themes.ts
//
// Registro central de famílias de layout. Cada família tem dois modos:
//   - "noite"  → versão escura  (html.dark)
//   - "dia"    → versão clara   (html sem .dark)
//
// O picker em Perfil escolhe a FAMÍLIA. O botão sol/lua na sidebar alterna
// o MODO dentro da família ativa.
//
// O id efetivo armazenado em localStorage e em `arqvalor.usuarios.layout`
// é composto: `<familia>-<modo>` (ex.: "sabio-noite", "classico-dia").
//
// Para adicionar uma NOVA família:
//   1. Defina dois blocos CSS em `src/styles/globals.css`:
//        html.dark[data-theme="<id>"]            (modo noite)
//        html:not(.dark)[data-theme="<id>"]      (modo dia)
//   2. Registre aqui no array FAMILIAS com cores de preview para os dois modos.

import type { MascoteNome } from '../components/ui/Mascote'

export type Modo = 'dia' | 'noite'

export interface CorPreview {
  bg:     string  // fundo do card
  accent: string  // cor de sotaque (borda, destaque)
  text:   string  // texto exemplo
}

export interface Familia {
  id:         string
  label:      string
  descricao:  string
  mascote?:   MascoteNome
  /** Friso do ambiente (public/skins), o mesmo usado em styles/skins.css. */
  cena?:      string
  cores: {
    dia:   CorPreview
    noite: CorPreview
  }
}

export const FAMILIAS: Familia[] = [
  {
    id: 'classico',
    label: 'Clássico',
    descricao: 'Identidade original do app — azul-grafite com verde-água.',
    cores: {
      dia:   { bg: '#ffffff', accent: '#00c896', text: '#111827' },
      noite: { bg: '#1a1f2e', accent: '#00c896', text: '#e8eaf0' },
    },
  },
  {
    id: 'sabio',
    label: 'Conselheiro',
    descricao: 'A biblioteca do estudioso: estante, luminária e madeira.',
    mascote: 'sabio',
    cena: '/skins/biblioteca.svg',
    cores: {
      dia:   { bg: '#fdf9f2', accent: '#8a6331', text: '#2e261b' },
      noite: { bg: '#2b241b', accent: '#d2a86c', text: '#eee6d8' },
    },
  },
  {
    id: 'arquiteta',
    label: 'Arquiteta',
    descricao: 'O estúdio de projetos: prancheta quadriculada e planta baixa.',
    mascote: 'arquiteta',
    cena: '/skins/prancheta.svg',
    cores: {
      dia:   { bg: '#fdf8fa', accent: '#9d4a73', text: '#2f202a' },
      noite: { bg: '#2f212c', accent: '#dc93b5', text: '#efe4ea' },
    },
  },
  {
    id: 'gato',
    label: 'Mago Gato',
    descricao: 'A torre do mago: telhados, lua crescente e céu estrelado.',
    mascote: 'gato',
    cena: '/skins/torre.svg',
    cores: {
      dia:   { bg: '#faf9ff', accent: '#5a489f', text: '#23203b' },
      noite: { bg: '#222039', accent: '#a897ea', text: '#e8e6f5' },
    },
  },
  {
    id: 'raposa',
    label: 'Raposa',
    descricao: 'A sala de estratégia: tabuleiro de xadrez e traços de cédula.',
    mascote: 'raposa',
    cena: '/skins/estrategia.svg',
    cores: {
      dia:   { bg: '#f8fcf9', accent: '#2b704c', text: '#1b2b21' },
      noite: { bg: '#1a2c22', accent: '#79c696', text: '#e2eee6' },
    },
  },
]

export const FAMILIA_PADRAO: Familia['id'] = 'classico'
export const MODO_PADRAO:    Modo          = 'noite'

export function familiaPorId(id: string | null | undefined): Familia {
  return FAMILIAS.find(f => f.id === id) ?? FAMILIAS.find(f => f.id === FAMILIA_PADRAO)!
}

/** Compõe o id armazenado (`<familia>-<modo>`). */
export function gerarLayoutId(familia: Familia['id'], modo: Modo): string {
  return `${familia}-${modo}`
}

/** Quebra um id composto. Aliases legados (dark/light/classico/escuro/etc)
 *  são convertidos para o par família + modo equivalente. */
export function parseLayoutId(raw: string | null | undefined): { familia: Familia['id']; modo: Modo } {
  if (!raw) return { familia: FAMILIA_PADRAO, modo: MODO_PADRAO }
  // Aliases de versões anteriores
  if (raw === 'dark' || raw === 'escuro')   return { familia: 'classico', modo: 'noite' }
  if (raw === 'light' || raw === 'claro')   return { familia: 'classico', modo: 'dia' }
  if (raw === 'classico')                   return { familia: 'classico', modo: 'noite' }
  if (raw === 'midnight')                   return { familia: 'classico', modo: 'noite' }
  if (raw === 'sepia')                      return { familia: 'classico', modo: 'dia' }
  // Aliases dos nomes antigos dos mascotes
  if (raw === 'engenheira')                 return { familia: 'arquiteta', modo: 'noite' }
  if (raw === 'engenheira-noite')           return { familia: 'arquiteta', modo: 'noite' }
  if (raw === 'engenheira-dia')             return { familia: 'arquiteta', modo: 'dia' }
  if (raw === 'mago')                       return { familia: 'gato', modo: 'noite' }
  if (raw === 'mago-noite')                 return { familia: 'gato', modo: 'noite' }
  if (raw === 'mago-dia')                   return { familia: 'gato', modo: 'dia' }
  // Formato composto família-modo
  const partes = raw.split('-')
  if (partes.length === 2) {
    const f = familiaPorId(partes[0])
    const m: Modo = partes[1] === 'dia' ? 'dia' : 'noite'
    return { familia: f.id, modo: m }
  }
  // ID nu (família sem modo) — assume noite
  const f = familiaPorId(raw)
  return { familia: f.id, modo: MODO_PADRAO }
}
