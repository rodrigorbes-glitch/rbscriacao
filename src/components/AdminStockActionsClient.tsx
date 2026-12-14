'use client';

import React, { useState, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  PackagePlus,
  PlusCircle,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { formatBRLFromCents, formatGramsAndKg } from '@/lib/format';

export interface SupplyItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  material_type: string | null;
  color_name: string | null;
  purchase_unit: string;
  consumption_unit: string;
  conversion_factor: number;
  stock_consumption_units: number;
  reserved_consumption_units: number;
  min_threshold_units: number;
  cost_per_purchase_unit_cents: number;
  cost_per_consumption_unit_cents: string | number;
  supplier_name: string | null;
  lead_time_days?: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  filament: 'Filamento',
  resin: 'Resina',
  packaging: 'Embalagem',
  hardware: 'Ferragem / Acessório',
  consumable: 'Consumível',
};

const SUPPLY_PRESETS = [
  {
    label: 'Filamento (1 kg → 1.000 g)',
    category: 'filament',
    materialType: 'PLA',
    purchaseUnit: 'kg',
    consumptionUnit: 'g',
    conversionFactor: '1000',
    minThresholdUnits: '1000',
    costPerPurchaseUnitBrl: '120.00',
  },
  {
    label: 'Resina (1 litro → 1.000 ml)',
    category: 'resin',
    materialType: 'Resina',
    purchaseUnit: 'litro',
    consumptionUnit: 'ml',
    conversionFactor: '1000',
    minThresholdUnits: '500',
    costPerPurchaseUnitBrl: '190.00',
  },
  {
    label: 'Embalagem (1 un → 1 un)',
    category: 'packaging',
    materialType: 'Papelão',
    purchaseUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: '1',
    minThresholdUnits: '25',
    costPerPurchaseUnitBrl: '3.50',
  },
  {
    label: 'Ferragem / Imã (1 pacote → 100 un)',
    category: 'hardware',
    materialType: 'Metal',
    purchaseUnit: 'pacote',
    consumptionUnit: 'un',
    conversionFactor: '100',
    minThresholdUnits: '20',
    costPerPurchaseUnitBrl: '45.00',
  },
  {
    label: 'Consumível (1 un → 1 un)',
    category: 'consumable',
    materialType: 'Diversos',
    purchaseUnit: 'un',
    consumptionUnit: 'un',
    conversionFactor: '1',
    minThresholdUnits: '5',
    costPerPurchaseUnitBrl: '25.00',
  },
];

function formatSupplyQty(units: number, consumptionUnit: string): string {
  const safe = Math.round(Number(units || 0));
  if (consumptionUnit === 'g') {
    return formatGramsAndKg(safe);
  }
  if (consumptionUnit === 'ml') {
    const liters = (safe / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${safe.toLocaleString('pt-BR')} ml (${liters} L)`;
  }
  return `${safe.toLocaleString('pt-BR')} ${consumptionUnit}`;
}

export function AdminStockActionsClient({ supplies }: { supplies: SupplyItem[] }) {
  const router = useRouter();
  const topPanelRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'purchase' | 'manage'>(
    supplies.length > 0 ? 'purchase' : 'manage'
  );
  const [editingSupplyId, setEditingSupplyId] = useState<string | null>(null);

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // --- Purchase form state ---
  const firstSupply = supplies[0];
  const [purchaseSupplyId, setPurchaseSupplyId] = useState<string>(firstSupply?.id || '');
  const [purchaseQty, setPurchaseQty] = useState<string>('1');
  const [unitPurchaseCostBrl, setUnitPurchaseCostBrl] = useState<string>(
    firstSupply ? (firstSupply.cost_per_purchase_unit_cents / 100).toFixed(2) : '120.00'
  );
  const [purchaseSupplierName, setPurchaseSupplierName] = useState<string>(
    firstSupply?.supplier_name || ''
  );
  const [dueDate, setDueDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [paidImmediately, setPaidImmediately] = useState<boolean>(true);
  const [purchaseLoading, setPurchaseLoading] = useState<boolean>(false);

  // --- Create / Edit Supply form state ---
  const [formName, setFormName] = useState<string>('');
  const [formSku, setFormSku] = useState<string>('');
  const [formCategory, setFormCategory] = useState<string>('filament');
  const [formMaterialType, setFormMaterialType] = useState<string>('PLA');
  const [formColorName, setFormColorName] = useState<string>('');
  const [formSupplierName, setFormSupplierName] = useState<string>('');
  const [formPurchaseUnit, setFormPurchaseUnit] = useState<string>('kg');
  const [formConsumptionUnit, setFormConsumptionUnit] = useState<string>('g');
  const [formConversionFactor, setFormConversionFactor] = useState<string>('1000');
  const [formCostPerPurchaseUnitBrl, setFormCostPerPurchaseUnitBrl] = useState<string>('120.00');
  const [formStockConsumptionUnits, setFormStockConsumptionUnits] = useState<string>('0');
  const [formMinThresholdUnits, setFormMinThresholdUnits] = useState<string>('1000');
  const [formLeadTimeDays, setFormLeadTimeDays] = useState<string>('5');
  const [manageLoading, setManageLoading] = useState<boolean>(false);

  // --- Table filter & deletion confirmation state ---
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Selected supply for purchase (fallback to first supply if current id was deleted)
  const selectedPurchaseSupply = useMemo(() => {
    return supplies.find((s) => s.id === purchaseSupplyId) || supplies[0] || null;
  }, [supplies, purchaseSupplyId]);

  const effectivePurchaseSupplyId = selectedPurchaseSupply?.id || '';

  const handleSelectPurchaseSupply = (nextId: string) => {
    setPurchaseSupplyId(nextId);
    const found = supplies.find((s) => s.id === nextId);
    if (found) {
      setUnitPurchaseCostBrl((found.cost_per_purchase_unit_cents / 100).toFixed(2));
      setPurchaseSupplierName(found.supplier_name || '');
    }
  };

  const openPurchaseForSupply = (s: SupplyItem) => {
    setActiveTab('purchase');
    setEditingSupplyId(null);
    setPurchaseSupplyId(s.id);
    setPurchaseQty('1');
    setUnitPurchaseCostBrl((s.cost_per_purchase_unit_cents / 100).toFixed(2));
    setPurchaseSupplierName(s.supplier_name || '');
    setFeedback(null);
    topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetManageForm = () => {
    setEditingSupplyId(null);
    setFormName('');
    setFormSku('');
    setFormCategory('filament');
    setFormMaterialType('PLA');
    setFormColorName('');
    setFormSupplierName('');
    setFormPurchaseUnit('kg');
    setFormConsumptionUnit('g');
    setFormConversionFactor('1000');
    setFormCostPerPurchaseUnitBrl('120.00');
    setFormStockConsumptionUnits('0');
    setFormMinThresholdUnits('1000');
    setFormLeadTimeDays('5');
  };

  const openCreateSupply = () => {
    resetManageForm();
    setActiveTab('manage');
    setFeedback(null);
    topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openEditSupply = (s: SupplyItem) => {
    setEditingSupplyId(s.id);
    setFormName(s.name || '');
    setFormSku(s.sku || '');
    setFormCategory(s.category || 'filament');
    setFormMaterialType(s.material_type || '');
    setFormColorName(s.color_name || '');
    setFormSupplierName(s.supplier_name || '');
    setFormPurchaseUnit(s.purchase_unit || 'kg');
    setFormConsumptionUnit(s.consumption_unit || 'g');
    setFormConversionFactor(String(s.conversion_factor || 1));
    setFormCostPerPurchaseUnitBrl((Number(s.cost_per_purchase_unit_cents || 0) / 100).toFixed(2));
    setFormStockConsumptionUnits(String(s.stock_consumption_units ?? 0));
    setFormMinThresholdUnits(String(s.min_threshold_units ?? 0));
    setFormLeadTimeDays(String(s.lead_time_days ?? 5));
    setActiveTab('manage');
    setFeedback(null);
    topPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const applyPreset = (preset: (typeof SUPPLY_PRESETS)[number]) => {
    setFormCategory(preset.category);
    setFormMaterialType(preset.materialType);
    setFormPurchaseUnit(preset.purchaseUnit);
    setFormConsumptionUnit(preset.consumptionUnit);
    setFormConversionFactor(preset.conversionFactor);
    setFormMinThresholdUnits(preset.minThresholdUnits);
    setFormCostPerPurchaseUnitBrl(preset.costPerPurchaseUnitBrl);
  };

  // Live calculations for Purchase tab
  const parsedPurchaseQty = Math.max(0, Number(purchaseQty) || 0);
  const parsedPurchaseUnitCost = Math.max(0, Number(unitPurchaseCostBrl) || 0);
  const purchaseConversion = Math.max(1, Number(selectedPurchaseSupply?.conversion_factor || 1));
  const computedAddedUnits = Math.round(parsedPurchaseQty * purchaseConversion);
  const computedPurchaseTotalCents = Math.round(parsedPurchaseQty * parsedPurchaseUnitCost * 100);
  const computedPurchaseUnitConsBrl = parsedPurchaseUnitCost / purchaseConversion;
  const projectedBalance =
    Number(selectedPurchaseSupply?.stock_consumption_units || 0) + computedAddedUnits;

  // Live calculations for Create/Edit tab
  const parsedFormConversion = Math.max(1, Math.round(Number(formConversionFactor) || 1));
  const parsedFormCostBrl = Math.max(0, Number(formCostPerPurchaseUnitBrl) || 0);
  const computedFormCostPerCons = parsedFormCostBrl / parsedFormConversion;

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectivePurchaseSupplyId) {
      setFeedback({ type: 'error', message: 'Cadastre ou selecione um insumo antes de registrar uma compra.' });
      return;
    }
    setPurchaseLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'purchase_supply',
          supplyId: effectivePurchaseSupplyId,
          purchaseQty: Number(purchaseQty),
          unitPurchaseCostBrl: Number(unitPurchaseCostBrl),
          supplierName: purchaseSupplierName.trim(),
          dueDate,
          paidImmediately,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao registrar compra de insumo.');
      }
      const unit = data.consumptionUnit || selectedPurchaseSupply?.consumption_unit || 'un';
      setFeedback({
        type: 'success',
        message: `Compra registrada! Entrada de +${Number(data.addedConsumptionUnits).toLocaleString('pt-BR')} ${unit} em "${data.supplyName || selectedPurchaseSupply?.name}" (Novo saldo: ${Number(data.newBalanceUnits).toLocaleString('pt-BR')} ${unit}) + Conta a Pagar lançada no Financeiro.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao registrar compra.',
      });
    } finally {
      setPurchaseLoading(false);
    }
  };

  const handleManageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManageLoading(true);
    setFeedback(null);
    try {
      const isEditing = Boolean(editingSupplyId);
      const res = await fetch('/api/admin/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isEditing ? 'update_supply' : 'create_supply',
          supplyId: editingSupplyId || undefined,
          name: formName.trim(),
          sku: formSku.trim() || undefined,
          category: formCategory,
          materialType: formMaterialType.trim() || null,
          colorName: formColorName.trim() || null,
          supplierName: formSupplierName.trim() || null,
          purchaseUnit: formPurchaseUnit.trim() || 'kg',
          consumptionUnit: formConsumptionUnit.trim() || 'g',
          conversionFactor: Number(formConversionFactor) || 1,
          costPerPurchaseUnitBrl: Number(formCostPerPurchaseUnitBrl) || 0,
          stockConsumptionUnits: Number(formStockConsumptionUnits) || 0,
          minThresholdUnits: Number(formMinThresholdUnits) || 0,
          leadTimeDays: Number(formLeadTimeDays) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao salvar insumo.');
      }

      const savedSupply = data.supply as SupplyItem | undefined;
      if (isEditing) {
        setFeedback({
          type: 'success',
          message: `Insumo "${savedSupply?.name || formName}" atualizado com sucesso!`,
        });
        if (savedSupply?.id && savedSupply.id === effectivePurchaseSupplyId) {
          setUnitPurchaseCostBrl(
            (Number(savedSupply.cost_per_purchase_unit_cents || 0) / 100).toFixed(2)
          );
          setPurchaseSupplierName(savedSupply.supplier_name || '');
        }
        resetManageForm();
      } else {
        setFeedback({
          type: 'success',
          message: `Novo insumo "${savedSupply?.name || formName}" (${savedSupply?.sku || ''}) cadastrado com sucesso! Agora você já pode registrar compras para ele.`,
        });
        if (savedSupply?.id) {
          setPurchaseSupplyId(savedSupply.id);
          setUnitPurchaseCostBrl((Number(savedSupply.cost_per_purchase_unit_cents || 0) / 100).toFixed(2));
          setPurchaseSupplierName(savedSupply.supplier_name || '');
        }
        resetManageForm();
      }
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao salvar insumo.',
      });
    } finally {
      setManageLoading(false);
    }
  };

  const handleDeleteSupply = async (s: SupplyItem) => {
    setDeletingId(s.id);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete_supply',
          supplyId: s.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao excluir insumo.');
      }
      if (editingSupplyId === s.id) {
        resetManageForm();
      }
      if (purchaseSupplyId === s.id) {
        const next = supplies.find((item) => item.id !== s.id);
        setPurchaseSupplyId(next?.id || '');
      }
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        message: `Insumo "${s.name}" removido do cadastro. Movimentações históricas anteriores permanecem preservadas no Kardex.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao excluir insumo.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Filtered supplies list
  const filteredSupplies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return supplies.filter((s) => {
      if (categoryFilter === 'critical') {
        if (s.stock_consumption_units > s.min_threshold_units) return false;
      } else if (categoryFilter !== 'all' && s.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.sku.toLowerCase().includes(q) ||
        (s.material_type || '').toLowerCase().includes(q) ||
        (s.color_name || '').toLowerCase().includes(q) ||
        (s.supplier_name || '').toLowerCase().includes(q)
      );
    });
  }, [supplies, searchQuery, categoryFilter]);

  const criticalCount = supplies.filter(
    (s) => s.stock_consumption_units <= s.min_threshold_units
  ).length;

  return (
    <div className="space-y-8">
      {/* Top Interactive Panel: Purchase vs. Create/Edit Supply */}
      <div
        ref={topPanelRef}
        className="rounded-3xl border border-[#D5C6EC] bg-white p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E2DA] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('purchase');
                setEditingSupplyId(null);
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'purchase'
                  ? 'bg-[#563487] text-white shadow-2xs'
                  : 'border border-[#E6E2DA] bg-[#FCFBF8] text-[#24232A] hover:border-[#563487] hover:text-[#563487]'
              }`}
            >
              <PackagePlus className="h-4 w-4" />
              <span>Registrar Compra de Insumo</span>
            </button>

            <button
              type="button"
              onClick={openCreateSupply}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'manage'
                  ? 'bg-[#563487] text-white shadow-2xs'
                  : 'border border-[#E6E2DA] bg-[#FCFBF8] text-[#24232A] hover:border-[#563487] hover:text-[#563487]'
              }`}
            >
              {editingSupplyId ? (
                <>
                  <Edit2 className="h-4 w-4" />
                  <span>Editando Insumo</span>
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  <span>+ Cadastrar Novo Insumo</span>
                </>
              )}
            </button>
          </div>

          <span className="text-[11px] font-semibold text-[#5A5863]">
            {supplies.length} {supplies.length === 1 ? 'insumo cadastrado' : 'insumos cadastrados'}
            {criticalCount > 0 ? ` • ${criticalCount} abaixo do mínimo` : ' • Todos abastecidos'}
          </span>
        </div>

        {feedback && (
          <div
            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs font-bold ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-rose-300 bg-rose-50 text-rose-800'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: PURCHASE FORM */}
        {activeTab === 'purchase' && (
          <form onSubmit={handlePurchaseSubmit} className="space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#24232A]">
                Registrar Compra / Entrada de Insumo no Estoque
              </h2>
              <p className="text-xs text-[#5A5863]">
                Converte automaticamente da unidade de compra para consumo (ex: kg → g, litro → ml, pacote → un) na fábrica (LOC-FAB) e lança o título de Contas a Pagar no Financeiro.
              </p>
            </div>

            {supplies.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D5CFC4] bg-[#FCFBF8] p-6 text-center text-xs text-[#5A5863]">
                <p className="font-semibold text-[#24232A]">
                  Nenhum insumo cadastrado ainda.
                </p>
                <p className="mt-1">
                  Cadastre primeiro seu filamento, resina, embalagem ou acessório para registrar compras.
                </p>
                <button
                  type="button"
                  onClick={openCreateSupply}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#563487] px-4 py-2 text-xs font-bold text-white hover:bg-[#462970] cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Cadastrar Primeiro Insumo</span>
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 text-xs">
                  <div className="sm:col-span-6">
                    <div className="flex items-center justify-between">
                      <label className="block font-bold text-[#5A5863]">Insumo cadastrado</label>
                      <button
                        type="button"
                        onClick={openCreateSupply}
                        className="text-[11px] font-bold text-[#563487] hover:underline cursor-pointer"
                      >
                        + Insumo não está na lista? Cadastrar novo
                      </button>
                    </div>
                    <select
                      value={effectivePurchaseSupplyId}
                      onChange={(e) => handleSelectPurchaseSupply(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                    >
                      {supplies.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.sku} — {s.name} (1 {s.purchase_unit} = {s.conversion_factor}{' '}
                          {s.consumption_unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block font-bold text-[#5A5863]">
                      Qtd Comprada ({selectedPurchaseSupply?.purchase_unit || 'un'})
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      required
                      value={purchaseQty}
                      onChange={(e) => setPurchaseQty(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block font-bold text-[#5A5863]">
                      Custo por {selectedPurchaseSupply?.purchase_unit || 'un'} (R$)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={unitPurchaseCostBrl}
                      onChange={(e) => setUnitPurchaseCostBrl(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block font-bold text-[#5A5863]">Fornecedor da Compra</label>
                    <input
                      type="text"
                      value={purchaseSupplierName}
                      onChange={(e) => setPurchaseSupplierName(e.target.value)}
                      placeholder="Ex: 3D Prime, Voolt3D, Bambu Lab, Klabin..."
                      className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block font-bold text-[#5A5863]">Vencimento (Financeiro)</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-end">
                    <div className="w-full rounded-xl border border-[#E6E2DA] bg-[#FCFBF8] px-3 py-2 text-[11px]">
                      <span className="block text-[#5A5863]">Total da Nota</span>
                      <strong className="text-sm font-extrabold text-[#563487]">
                        {formatBRLFromCents(computedPurchaseTotalCents)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Live conversion preview */}
                {selectedPurchaseSupply && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6E2DA] bg-[#FCFBF8] px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#5A5863]">
                      <span>
                        Entrada calculada:{' '}
                        <strong className="text-emerald-800">
                          +{computedAddedUnits.toLocaleString('pt-BR')}{' '}
                          {selectedPurchaseSupply.consumption_unit}
                        </strong>
                      </span>
                      <span>
                        Saldo após entrada:{' '}
                        <strong className="text-[#24232A]">
                          {formatSupplyQty(projectedBalance, selectedPurchaseSupply.consumption_unit)}
                        </strong>
                      </span>
                      <span>
                        Novo custo unitário:{' '}
                        <strong className="text-[#24232A]">
                          R$ {computedPurchaseUnitConsBrl.toFixed(3)} /{' '}
                          {selectedPurchaseSupply.consumption_unit}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs text-[#5A5863] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={paidImmediately}
                      onChange={(e) => setPaidImmediately(e.target.checked)}
                      className="accent-[#563487]"
                    />
                    Liquidar pagamento imediatamente no Caixa/Banco
                  </label>

                  <button
                    type="submit"
                    disabled={purchaseLoading || computedAddedUnits <= 0}
                    className="rounded-xl bg-[#563487] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#462970] disabled:opacity-50 transition cursor-pointer"
                  >
                    {purchaseLoading
                      ? 'Convertendo e Lançando...'
                      : `Dar Entrada (+${computedAddedUnits.toLocaleString('pt-BR')} ${selectedPurchaseSupply?.consumption_unit || 'un'}) & Gerar Conta`}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 2: CREATE OR EDIT SUPPLY FORM */}
        {activeTab === 'manage' && (
          <form onSubmit={handleManageSubmit} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#24232A]">
                  {editingSupplyId
                    ? `Editar Insumo: ${formName || editingSupplyId}`
                    : 'Cadastrar Novo Insumo no Estoque'}
                </h2>
                <p className="text-xs text-[#5A5863]">
                  {editingSupplyId
                    ? 'Altere nome, SKU, unidades de conversão, custo, fornecedor, estoque mínimo ou ajuste o saldo físico atual (ajustes manuais são auditados no Kardex).'
                    : 'Adicione qualquer tipo de filamento, resina, embalagem, ferragem ou consumível com sua própria regra de conversão de compra → consumo.'}
                </p>
              </div>
              {editingSupplyId && (
                <button
                  type="button"
                  onClick={() => {
                    resetManageForm();
                    setActiveTab('purchase');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E6E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A5863] hover:text-[#24232A] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancelar Edição</span>
                </button>
              )}
            </div>

            {!editingSupplyId && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[#5A5863] uppercase">
                  Preenchimento rápido por tipo de insumo (opcional):
                </span>
                <div className="flex flex-wrap gap-2">
                  {SUPPLY_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="rounded-lg border border-[#D5C6EC] bg-[#F3EFFA] px-2.5 py-1.5 text-[11px] font-semibold text-[#563487] hover:bg-[#EAE2F8] transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 text-xs">
              <div className="sm:col-span-5">
                <label className="block font-bold text-[#5A5863]">Nome do Insumo *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Filamento PLA Seda Rosa 1,75mm"
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-[#5A5863]">SKU (código)</label>
                <input
                  type="text"
                  value={formSku}
                  onChange={(e) => setFormSku(e.target.value)}
                  placeholder="Auto se vazio (ex: INS-PLA-01)"
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 font-mono text-[#24232A] uppercase"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">Categoria</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                >
                  <option value="filament">Filamento (FDM)</option>
                  <option value="resin">Resina (SLA / LCD)</option>
                  <option value="packaging">Embalagem / Proteção</option>
                  <option value="hardware">Ferragem / Imã / Acessório</option>
                  <option value="consumable">Consumível / Manutenção</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">Tipo de Material</label>
                <input
                  type="text"
                  list="rbs-material-options"
                  value={formMaterialType}
                  onChange={(e) => setFormMaterialType(e.target.value)}
                  placeholder="Ex: PLA, PETG, ABS, TPU, Resina..."
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
                <datalist id="rbs-material-options">
                  <option value="PLA" />
                  <option value="PLA Silk" />
                  <option value="PETG" />
                  <option value="ABS" />
                  <option value="ASA" />
                  <option value="TPU" />
                  <option value="Resina" />
                  <option value="Papelão" />
                  <option value="Metal" />
                  <option value="Acrílico" />
                </datalist>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">Cor / Acabamento</label>
                <input
                  type="text"
                  value={formColorName}
                  onChange={(e) => setFormColorName(e.target.value)}
                  placeholder="Ex: Preto Fosco, Cobre Seda, Natural..."
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">Fornecedor Padrão</label>
                <input
                  type="text"
                  value={formSupplierName}
                  onChange={(e) => setFormSupplierName(e.target.value)}
                  placeholder="Ex: 3D Prime, Voolt3D, Klabin..."
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-[#5A5863]">Unidade de Compra</label>
                <input
                  type="text"
                  list="rbs-purchase-unit-options"
                  required
                  value={formPurchaseUnit}
                  onChange={(e) => setFormPurchaseUnit(e.target.value)}
                  placeholder="kg, litro, pacote, un..."
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
                <datalist id="rbs-purchase-unit-options">
                  <option value="kg" />
                  <option value="rolo" />
                  <option value="litro" />
                  <option value="pacote" />
                  <option value="caixa" />
                  <option value="un" />
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-[#5A5863]">Unidade de Consumo</label>
                <input
                  type="text"
                  list="rbs-consumption-unit-options"
                  required
                  value={formConsumptionUnit}
                  onChange={(e) => setFormConsumptionUnit(e.target.value)}
                  placeholder="g, ml, un, m..."
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
                <datalist id="rbs-consumption-unit-options">
                  <option value="g" />
                  <option value="ml" />
                  <option value="un" />
                  <option value="m" />
                  <option value="cm" />
                </datalist>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-[#5A5863]">
                  Fator (1 {formPurchaseUnit || 'un'} = ? {formConsumptionUnit || 'un'})
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={formConversionFactor}
                  onChange={(e) => setFormConversionFactor(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-[#5A5863]">
                  Custo por {formPurchaseUnit || 'un'} (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={formCostPerPurchaseUnitBrl}
                  onChange={(e) => setFormCostPerPurchaseUnitBrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
                <span className="mt-1 block text-[10px] text-[#6E6B78]">
                  = R$ {computedFormCostPerCons.toFixed(3)} / {formConsumptionUnit || 'un'}
                </span>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">
                  {editingSupplyId
                    ? `Saldo Físico Atual (${formConsumptionUnit || 'un'})`
                    : `Saldo Inicial em Estoque (${formConsumptionUnit || 'un'})`}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={formStockConsumptionUnits}
                  onChange={(e) => setFormStockConsumptionUnits(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">
                  Estoque Mínimo p/ Alerta ({formConsumptionUnit || 'un'})
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={formMinThresholdUnits}
                  onChange={(e) => setFormMinThresholdUnits(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-[#5A5863]">Prazo do Fornecedor (dias)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formLeadTimeDays}
                  onChange={(e) => setFormLeadTimeDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] px-3 py-2.5 text-[#24232A]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              {editingSupplyId && (
                <button
                  type="button"
                  onClick={resetManageForm}
                  className="rounded-xl border border-[#E6E2DA] bg-white px-4 py-2.5 text-xs font-bold text-[#5A5863] hover:text-[#24232A] cursor-pointer"
                >
                  Limpar / Novo Insumo
                </button>
              )}
              <button
                type="submit"
                disabled={manageLoading}
                className="rounded-xl bg-[#563487] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#462970] disabled:opacity-50 transition cursor-pointer"
              >
                {manageLoading
                  ? 'Salvando...'
                  : editingSupplyId
                    ? 'Salvar Alterações do Insumo'
                    : 'Cadastrar Novo Insumo'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Section 1: Interactive Supplies Inventory Table */}
      <section className="rounded-3xl border border-[#E6E2DA] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#24232A]">
              1. Saldo de Insumos de Manufatura 3D (Filamentos, Resinas, Embalagens & Acessórios)
            </h2>
            <p className="text-xs text-[#5A5863]">
              Clique em <strong>Comprar</strong> para dar entrada rápida, <strong>Editar</strong> para alterar dados ou ajustar saldo, ou <strong>+ Novo Insumo</strong> para adicionar novos materiais.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateSupply}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#563487] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#462970] transition cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Novo Insumo</span>
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B78]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, SKU, material, cor ou fornecedor..."
              className="w-full rounded-xl border border-[#D5CFC4] bg-[#FCFBF8] pl-9 pr-3 py-2 text-xs text-[#24232A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { id: 'all', label: `Todos (${supplies.length})` },
              { id: 'critical', label: `Críticos (${criticalCount})` },
              { id: 'filament', label: 'Filamentos' },
              { id: 'resin', label: 'Resinas' },
              { id: 'packaging', label: 'Embalagens' },
              { id: 'hardware', label: 'Ferragens' },
              { id: 'consumable', label: 'Consumíveis' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition cursor-pointer ${
                  categoryFilter === f.id
                    ? 'bg-[#563487] text-white'
                    : 'border border-[#E6E2DA] bg-[#FCFBF8] text-[#5A5863] hover:border-[#563487] hover:text-[#563487]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredSupplies.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D5CFC4] bg-[#FCFBF8] p-8 text-center text-xs text-[#5A5863]">
              Nenhum insumo encontrado com os filtros atuais.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E2DA] text-[11px] text-[#5A5863] uppercase">
                  <th className="py-3 pr-3">SKU / Insumo</th>
                  <th className="py-3 pr-3">Conversão Compra→Consumo</th>
                  <th className="py-3 pr-3">Saldo Físico Total</th>
                  <th className="py-3 pr-3">Reservado / Livre</th>
                  <th className="py-3 pr-3">Custo Unitário</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E2DA] text-[#24232A]">
                {filteredSupplies.map((s) => {
                  const freeUnits = s.stock_consumption_units - s.reserved_consumption_units;
                  const isCritical = s.stock_consumption_units <= s.min_threshold_units;
                  const catLabel = CATEGORY_LABELS[s.category] || s.category;
                  const isConfirmingDelete = confirmDeleteId === s.id;

                  return (
                    <tr
                      key={s.id}
                      className={editingSupplyId === s.id ? 'bg-[#F3EFFA]/60' : undefined}
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-[#24232A]">{s.name}</strong>
                          <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#5A5863]">
                            {catLabel}
                          </span>
                        </div>
                        <span className="mt-0.5 block font-mono text-[11px] text-[#6E6B78]">
                          {s.sku}
                          {s.material_type ? ` • ${s.material_type}` : ''}
                          {s.color_name ? ` (${s.color_name})` : ''}
                          {s.supplier_name ? ` • ${s.supplier_name}` : ''}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-[#5A5863] whitespace-nowrap">
                        1 {s.purchase_unit} = {Number(s.conversion_factor).toLocaleString('pt-BR')}{' '}
                        {s.consumption_unit}
                      </td>
                      <td className="py-3.5 pr-3 font-bold text-[#24232A] whitespace-nowrap">
                        {formatSupplyQty(s.stock_consumption_units, s.consumption_unit)}
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <span className="block text-[11px] text-amber-900">
                          Res.: {Number(s.reserved_consumption_units).toLocaleString('pt-BR')}{' '}
                          {s.consumption_unit}
                        </span>
                        <span className="block font-extrabold text-emerald-800">
                          Livre: {Number(freeUnits).toLocaleString('pt-BR')} {s.consumption_unit}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-[#5A5863] whitespace-nowrap">
                        {formatBRLFromCents(s.cost_per_purchase_unit_cents)} / {s.purchase_unit}
                        <span className="block text-[10px] text-[#6E6B78]">
                          (R$ {(Number(s.cost_per_consumption_unit_cents) / 100).toFixed(3)} /{' '}
                          {s.consumption_unit})
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        {isCritical ? (
                          <span className="rounded-md bg-rose-500/20 border border-rose-300 px-2 py-1 text-[10px] font-bold text-rose-800 uppercase">
                            Crítico (≤ {Number(s.min_threshold_units).toLocaleString('pt-BR')}{' '}
                            {s.consumption_unit})
                          </span>
                        ) : (
                          <span className="rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 uppercase">
                            Abastecido
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-rose-700">Excluir?</span>
                            <button
                              type="button"
                              disabled={deletingId === s.id}
                              onClick={() => handleDeleteSupply(s)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                            >
                              {deletingId === s.id ? '...' : 'Sim'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-[#E6E2DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#5A5863] hover:text-[#24232A] cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPurchaseForSupply(s)}
                              title="Registrar compra deste insumo"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F3EFFA] border border-[#D5C6EC] px-2.5 py-1.5 text-[11px] font-bold text-[#563487] hover:bg-[#EAE2F8] transition cursor-pointer"
                            >
                              <ShoppingCart className="h-3.5 w-3.5" />
                              <span>Comprar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditSupply(s)}
                              title="Editar cadastro ou saldo"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DA] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#24232A] hover:border-[#563487] hover:text-[#563487] transition cursor-pointer"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              title="Excluir insumo"
                              className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                              aria-label={`Excluir ${s.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
