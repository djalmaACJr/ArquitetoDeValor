// src/pages/AssistenteComprasPage.tsx
//
// Assistente de compras (usuário final, 100% pessoal — como Murais/Agenda). O usuário cadastra
// endereços de entrega, responde a uma entrevista sobre o que quer comprar e a pesquisa consulta as
// lojas integradas (Mercado Livre/Amazon) e/ou a IA dele, que procura na internet (ver supabase/functions/compras). Ofertas de marketplaces configurados em
// /admin/afiliados trazem o link de afiliado já montado.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingCart, Settings } from 'lucide-react'
import { useAdmin } from '../hooks/useAdmin'
import { useAfiliados } from '../hooks/useAfiliados'
import { useEnderecosEntrega, useFontesCompra, usePesquisasCompra } from '../hooks/useCompras'
import { MARKETPLACES_AFILIADOS } from '../lib/marketplacesAfiliados'
import type { CriteriosCompra } from '../types'
import EnderecosEntrega from '../components/compras/EnderecosEntrega'
import EntrevistaCompra from '../components/compras/EntrevistaCompra'
import ListaPesquisas from '../components/compras/ListaPesquisas'

export default function AssistenteComprasPage() {
  const isAdmin = useAdmin()
  const { enderecos } = useEnderecosEntrega()
  const { pesquisas, loading, criar, executar, excluir } = usePesquisasCompra()
  const { configs } = useAfiliados()
  const fontes = useFontesCompra()
  const [executandoId, setExecutandoId] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // Lojas com programa de afiliados configurado (o usuário escolhe onde procurar primeiro).
  const lojas = MARKETPLACES_AFILIADOS
    .filter(m => configs.some(c => c.marketplace === m.slug && c.ativo && (c.identificador || c.modelo_link)))
    .map(m => ({ slug: m.slug, nome: m.nome }))

  const rodar = async (id: string): Promise<string | null> => {
    setExecutandoId(id); setAviso(null)
    const res = await executar(id)
    setExecutandoId(null)
    return res.ok ? null : (res.erro ?? 'Não foi possível pesquisar agora.')
  }

  const iniciar = async (criterios: CriteriosCompra, enderecoId: string): Promise<string | null> => {
    const nova = await criar({ ...criterios, endereco_id: enderecoId })
    if (!nova.ok || !nova.dados) return nova.erro ?? 'Não foi possível criar a pesquisa.'
    const e = await rodar(nova.dados.id)
    if (e) setAviso(e) // a pesquisa ficou salva (com o erro) e pode ser repetida na lista
    return null
  }

  const repetir = async (id: string) => { const e = await rodar(id); if (e) setAviso(e) }

  const apagar = async (id: string) => {
    if (!window.confirm('Excluir esta pesquisa e as ofertas encontradas?')) return
    await excluir(id)
  }

  return (
    <div className="p-3 sm:p-4 w-full flex flex-col gap-3">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <ShoppingCart size={22} style={{ color: '#00c896' }} />
          <h1 className="text-[22px] font-semibold flex-1" style={{ color: '#e8eaf0' }}>Assistente de compras</h1>
          {isAdmin && (
            <Link to="/admin/afiliados" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] border hover:bg-white/5" style={{ color: '#aab1c5', borderColor: 'rgba(255,255,255,0.12)' }}>
              <Settings size={13} /> Links de afiliados
            </Link>
          )}
        </div>
        <p className="text-[14px]" style={{ color: '#8b92a8' }}>
          Diga o que você quer comprar e a pesquisa procura as melhores ofertas, olhando o preço, o frete e o prazo de entrega para o seu endereço.
        </p>
      </div>

      <EnderecosEntrega />
      <EntrevistaCompra enderecos={enderecos} lojas={lojas} fontes={fontes} ocupado={executandoId !== null} onIniciar={iniciar} />

      {aviso && (
        <p role="alert" className="text-[14px] rounded-lg border px-3 py-2" style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}>
          {aviso}{' '}
          {/IA|Integração/i.test(aviso) && <Link to="/perfil#integracao-ia" className="underline">Abrir Integração com IA</Link>}
        </p>
      )}

      <div>
        <h2 className="text-[17px] font-semibold mb-2" style={{ color: '#e8eaf0' }}>Minhas pesquisas</h2>
        {loading ? <p className="text-[14px]" style={{ color: '#8b92a8' }}>Carregando…</p>
          : <ListaPesquisas pesquisas={pesquisas} enderecos={enderecos} executandoId={executandoId} onRepetir={repetir} onExcluir={apagar} />}
      </div>
    </div>
  )
}
