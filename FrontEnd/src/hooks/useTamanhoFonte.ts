import { useSyncExternalStore } from 'react'
import {
  subscribeTamanhoFonte, getTamanhoFonteSnapshot, setTamanhoFonte,
  getContextoFonte, NIVEIS_FONTE, NIVEL_PADRAO, ROTULO_CONTEXTO,
} from '../lib/tamanhoFonte'

export function useTamanhoFonte() {
  const nivel = useSyncExternalStore(subscribeTamanhoFonte, getTamanhoFonteSnapshot)
  return { nivel, setNivel: setTamanhoFonte, contexto: getContextoFonte() }
}

export { NIVEIS_FONTE, NIVEL_PADRAO, ROTULO_CONTEXTO }
