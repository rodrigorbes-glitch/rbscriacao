import React from 'react';
import { getDb } from '@/db';
import { HelpBalloon } from '@/components/HelpBalloon';
import { AdminStockActionsClient, type SupplyItem } from '@/components/AdminStockActionsClient';

export const dynamic = 'force-dynamic';

export default async function AdminEstoquePage() {
  const db = await getDb();

  const supplies = await db.query<SupplyItem>(
    'SELECT * FROM inventory_supplies ORDER BY name ASC'
  );

  const balances = await db.query<{
    id: string;
    on_hand_qty: number;
    reserved_qty: number;
    min_stock_qty: number;
    product_name: string;
    sku: string;
    location_code: string;
    location_name: string;
    location_type: string;
  }>(
    `SELECT ib.*, p.name as product_name, p.sku, il.code as location_code, il.name as location_name, il.location_type
     FROM inventory_balances ib
     JOIN products p ON p.id = ib.product_id
     JOIN inventory_locations il ON il.id = ib.location_id
     ORDER BY il.code ASC, p.name ASC`
  );

  const movements = await db.query<{
    id: string;
    item_type: string;
    movement_type: string;
    quantity: number;
    unit_cost_cents: number;
    reason: string;
    actor_name: string;
    created_at: string;
    consumption_unit: string | null;
  }>(
    `SELECT im.*, s.consumption_unit
     FROM inventory_movements im
     LEFT JOIN inventory_supplies s ON s.id = im.supply_id
     ORDER BY im.created_at DESC
     LIMIT 20`
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E2DA] pb-5">
        <div>
          <span className="text-xs font-bold tracking-wider text-[#563487] uppercase">
            RBS Operações → Estoque Multi-Local & Insumos 3D
          </span>
          <h1 className="mt-1 text-2xl font-black text-[#24232A] sm:text-3xl">
            Estoque de Insumos, Compras, Produtos Acabados e Consignação
          </h1>
          <p className="mt-1 text-xs text-[#5A5863]">
            Cadastre, edite e gerencie filamentos (kg → g), resinas (L → ml), embalagens e acessórios, registre compras integradas ao Financeiro e acompanhe saldos por local.
          </p>
        </div>
        <HelpBalloon moduleSlug="estoque" />
      </div>

      {/* Interactive Supply Purchase + CRUD Manager + Supplies Table (Section 1) */}
      <AdminStockActionsClient supplies={supplies} />

      {/* 2. Authoritative Product Balances per Location (Internal vs. Consigned) */}
      <section className="rounded-3xl border border-[#E6E2DA] bg-white p-6">
        <h2 className="text-base font-extrabold text-[#24232A]">
          2. Saldos de Produtos Acabados por Local (Separando Expedição Própria vs. Ponto Físico Consignado)
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6E2DA] text-[11px] text-[#5A5863] uppercase">
                <th className="py-3 pr-3">Local de Estoque</th>
                <th className="py-3 pr-3">Peça 3D / SKU</th>
                <th className="py-3 pr-3 text-center">Físico (On-Hand)</th>
                <th className="py-3 pr-3 text-center">Reservado (Pedidos)</th>
                <th className="py-3 text-right">Disponível p/ Venda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2DA] text-[#24232A]">
              {balances.map((b) => {
                const avail = Math.max(0, b.on_hand_qty - b.reserved_qty);
                const isConsig = b.location_type === 'consignment_partner';
                return (
                  <tr key={b.id}>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                          isConsig
                            ? 'bg-[#F3EFFA] text-[#563487] border border-[#D5C6EC]'
                            : 'bg-sky-50 text-sky-900'
                        }`}
                      >
                        {b.location_code}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#5A5863]">{b.location_name}</span>
                    </td>
                    <td className="py-3 pr-3">
                      <strong className="text-[#24232A]">{b.product_name}</strong>
                      <span className="ml-2 font-mono text-[11px] text-[#6E6B78]">{b.sku}</span>
                    </td>
                    <td className="py-3 pr-3 text-center font-bold">{b.on_hand_qty} un</td>
                    <td className="py-3 pr-3 text-center text-amber-900">{b.reserved_qty} un</td>
                    <td className="py-3 text-right font-extrabold text-emerald-800">
                      {avail} un {isConsig ? '(Consignado no Parceiro)' : '(Online RBS)'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Movements Ledger */}
      <section className="rounded-3xl border border-[#E6E2DA] bg-white p-6">
        <h2 className="text-base font-extrabold text-[#24232A]">
          3. Kardex / Histórico Auditado de Movimentações de Estoque
        </h2>
        <div className="mt-4 space-y-2.5 text-xs">
          {movements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D5CFC4] bg-[#FCFBF8] p-6 text-center text-[#5A5863]">
              Nenhuma movimentação registrada ainda. Ao registrar compras ou ajustar saldos de insumos, o histórico aparecerá aqui automaticamente.
            </div>
          ) : (
            movements.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6E2DA] bg-[#FCFBF8] p-3.5"
              >
                <div>
                  <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[10px] font-bold text-[#563487] uppercase">
                    {m.movement_type}
                  </span>
                  <strong className="ml-2 text-[#24232A]">{m.reason}</strong>
                  <span className="block text-[11px] text-[#6E6B78]">
                    Operador: {m.actor_name}
                  </span>
                </div>
                <span className="font-mono text-sm font-extrabold text-[#24232A]">
                  Qtd: {Number(m.quantity).toLocaleString('pt-BR')}{' '}
                  {m.item_type === 'supply' ? m.consumption_unit || 'un' : 'un'}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
