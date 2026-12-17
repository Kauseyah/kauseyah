"use client";

import React from "react";
import { Globe, PackageCheck, Clock, Sparkles, Check } from "lucide-react";
import type { ProductOrderType } from "@/types";

export interface ProductOrderConfigState {
  orderType: ProductOrderType;
  isInternationalShippingAvailable: boolean;
  preOrderEnabled: boolean;
  preOrderManufacturingDays: string;
  preOrderDispatchDays: string;
  preOrderDescription: string;
  customOrderEnabled: boolean;
  customizationInstructions: string;
  customizationOptionsText: string;
  allowReferenceImage: boolean;
  customMinQuantity: string;
  customEstimatedProductionDays: string;
}

export const DEFAULT_PRODUCT_ORDER_CONFIG: ProductOrderConfigState = {
  orderType: "buy_now",
  isInternationalShippingAvailable: false,
  preOrderEnabled: false,
  preOrderManufacturingDays: "14",
  preOrderDispatchDays: "18",
  preOrderDescription: "",
  customOrderEnabled: false,
  customizationInstructions: "",
  customizationOptionsText: "",
  allowReferenceImage: true,
  customMinQuantity: "1",
  customEstimatedProductionDays: "21",
};

export function orderConfigFromProduct(prod: any): ProductOrderConfigState {
  const orderType: ProductOrderType =
    prod?.order_type === "pre_order" || prod?.order_type === "custom_order"
      ? prod.order_type
      : "buy_now";

  const optionsText = Array.isArray(prod?.customization_options)
    ? prod.customization_options.join(", ")
    : "";

  return {
    orderType,
    isInternationalShippingAvailable: Boolean(prod?.is_international_shipping_available),
    preOrderEnabled:
      prod?.pre_order_enabled !== undefined ? Boolean(prod.pre_order_enabled) : orderType === "pre_order",
    preOrderManufacturingDays:
      prod?.pre_order_manufacturing_days != null ? String(prod.pre_order_manufacturing_days) : "14",
    preOrderDispatchDays:
      prod?.pre_order_dispatch_days != null ? String(prod.pre_order_dispatch_days) : "18",
    preOrderDescription: prod?.pre_order_description || "",
    customOrderEnabled:
      prod?.custom_order_enabled !== undefined
        ? Boolean(prod.custom_order_enabled)
        : orderType === "custom_order",
    customizationInstructions: prod?.customization_instructions || "",
    customizationOptionsText: optionsText,
    allowReferenceImage:
      prod?.allow_reference_image !== undefined ? Boolean(prod.allow_reference_image) : true,
    customMinQuantity:
      prod?.custom_min_quantity != null ? String(prod.custom_min_quantity) : "1",
    customEstimatedProductionDays:
      prod?.custom_estimated_production_days != null
        ? String(prod.custom_estimated_production_days)
        : "21",
  };
}

export function appendOrderConfigToFormData(
  formData: FormData,
  config: ProductOrderConfigState
) {
  formData.set("order_type", config.orderType);
  formData.set(
    "is_international_shipping_available",
    config.isInternationalShippingAvailable ? "true" : "false"
  );
  formData.set("pre_order_enabled", config.preOrderEnabled ? "true" : "false");
  if (config.preOrderManufacturingDays.trim()) {
    formData.set("pre_order_manufacturing_days", config.preOrderManufacturingDays.trim());
  }
  if (config.preOrderDispatchDays.trim()) {
    formData.set("pre_order_dispatch_days", config.preOrderDispatchDays.trim());
  }
  if (config.preOrderDescription.trim()) {
    formData.set("pre_order_description", config.preOrderDescription.trim());
  }
  formData.set("custom_order_enabled", config.customOrderEnabled ? "true" : "false");
  if (config.customizationInstructions.trim()) {
    formData.set("customization_instructions", config.customizationInstructions.trim());
  }
  const options = config.customizationOptionsText
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  formData.set("customization_options", JSON.stringify(options));
  formData.set("allow_reference_image", config.allowReferenceImage ? "true" : "false");
  formData.set("custom_min_quantity", config.customMinQuantity.trim() || "1");
  if (config.customEstimatedProductionDays.trim()) {
    formData.set(
      "custom_estimated_production_days",
      config.customEstimatedProductionDays.trim()
    );
  }
}

interface Props {
  config: ProductOrderConfigState;
  onChange: (next: ProductOrderConfigState) => void;
}

const ORDER_TYPE_OPTIONS: Array<{
  value: ProductOrderType;
  label: string;
  badge: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    value: "buy_now",
    label: "Buy Now",
    badge: "Ready to Ship",
    description: "In-stock product available for immediate purchase and standard shipping.",
    icon: <PackageCheck size={18} className="text-emerald-400" />,
  },
  {
    value: "pre_order",
    label: "Pre-Order",
    badge: "Made After Order",
    description: "Crafted by artisans after the customer places an order.",
    icon: <Clock size={18} className="text-amber-400" />,
  },
  {
    value: "custom_order",
    label: "Custom Order",
    badge: "Personalized",
    description: "Customized to customer specifications with quotation workflow.",
    icon: <Sparkles size={18} className="text-orange-400" />,
  },
];

export default function ProductOrderConfigSection({ config, onChange }: Props) {
  const updateField = <K extends keyof ProductOrderConfigState>(
    key: K,
    value: ProductOrderConfigState[K]
  ) => {
    onChange({ ...config, [key]: value });
  };

  const handleOrderTypeSelect = (orderType: ProductOrderType) => {
    onChange({
      ...config,
      orderType,
      preOrderEnabled: orderType === "pre_order" ? true : config.preOrderEnabled,
      customOrderEnabled: orderType === "custom_order" ? true : config.customOrderEnabled,
    });
  };

  return (
    <div className="bg-slate-900 rounded-2xl border border-slate-800 shadow-sm p-6 sm:p-8 space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-lg font-bold text-white">
          Order Type &amp; International Shipping
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Configure how customers purchase this product and whether international shipping is permitted.
        </p>
      </div>

      {/* 1. Mandatory Product Order Type Selector */}
      <div className="space-y-2.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
          Product Order Type <span className="text-orange-500">*</span>
        </label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ORDER_TYPE_OPTIONS.map((option) => {
            const isSelected = config.orderType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleOrderTypeSelect(option.value)}
                aria-pressed={isSelected}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? "bg-orange-950/30 border-orange-500 ring-1 ring-orange-500/40"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {option.icon}
                    <span className="text-sm font-bold text-white">{option.label}</span>
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center">
                      <Check size={12} />
                    </span>
                  )}
                </div>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 mb-2">
                  {option.badge}
                </span>
                <p className="text-xs text-slate-400 leading-relaxed">{option.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Conditional Pre-Order Configuration */}
      {config.orderType === "pre_order" && (
        <div className="bg-slate-950 border border-amber-500/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-400 flex items-center gap-2">
              <Clock size={16} />
              Pre-Order Manufacturing Configuration
            </h3>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.preOrderEnabled}
                onChange={(e) => updateField("preOrderEnabled", e.target.checked)}
                className="w-4 h-4 rounded accent-orange-500"
              />
              <span>Pre-Order Available</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Estimated Manufacturing Duration (Days) <span className="text-orange-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={config.preOrderManufacturingDays}
                onChange={(e) => updateField("preOrderManufacturingDays", e.target.value)}
                placeholder="e.g. 14"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Estimated Dispatch Duration (Days) <span className="text-orange-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={config.preOrderDispatchDays}
                onChange={(e) => updateField("preOrderDispatchDays", e.target.value)}
                placeholder="e.g. 18"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Customer-Facing Pre-Order Description
            </label>
            <textarea
              rows={3}
              value={config.preOrderDescription}
              onChange={(e) => updateField("preOrderDescription", e.target.value)}
              placeholder="Explain that this handloom piece is woven after the order is placed and outline expected delivery milestones."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>
      )}

      {/* 3. Conditional Custom Order Configuration */}
      {config.orderType === "custom_order" && (
        <div className="bg-slate-950 border border-orange-500/30 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-orange-400 flex items-center gap-2">
              <Sparkles size={16} />
              Custom Order Configuration
            </h3>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.customOrderEnabled}
                  onChange={(e) => updateField("customOrderEnabled", e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-500"
                />
                <span>Customization Enabled</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.allowReferenceImage}
                  onChange={(e) => updateField("allowReferenceImage", e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-500"
                />
                <span>Allow Reference Image Uploads</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Minimum Customization Quantity <span className="text-orange-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                required
                value={config.customMinQuantity}
                onChange={(e) => updateField("customMinQuantity", e.target.value)}
                placeholder="1"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Estimated Production Duration (Days)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={config.customEstimatedProductionDays}
                onChange={(e) => updateField("customEstimatedProductionDays", e.target.value)}
                placeholder="e.g. 21"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Accepted Customization Options (comma-separated)
            </label>
            <input
              type="text"
              value={config.customizationOptionsText}
              onChange={(e) => updateField("customizationOptionsText", e.target.value)}
              placeholder="e.g. Custom Size, Colour Palette, Border Motif, Monogramming"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              Customization Instructions for Customers
            </label>
            <textarea
              rows={3}
              value={config.customizationInstructions}
              onChange={(e) => updateField("customizationInstructions", e.target.value)}
              placeholder="Describe what measurements, colours, fabric preferences, or reference motifs the customer should provide."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>
      )}

      {/* 4. Independent International Shipping Toggle */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Globe size={18} className="text-orange-400 shrink-0 mt-0.5" />
          <div>
            <span className="text-sm font-bold text-white block">
              International Shipping Eligibility
            </span>
            <span className="text-xs text-slate-400 block mt-0.5">
              Independently control whether this product can be ordered for delivery outside India.
            </span>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-1 shrink-0">
          <button
            type="button"
            onClick={() => updateField("isInternationalShippingAvailable", true)}
            aria-pressed={config.isInternationalShippingAvailable}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              config.isInternationalShippingAvailable
                ? "bg-emerald-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Available
          </button>
          <button
            type="button"
            onClick={() => updateField("isInternationalShippingAvailable", false)}
            aria-pressed={!config.isInternationalShippingAvailable}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              !config.isInternationalShippingAvailable
                ? "bg-slate-700 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Not Available
          </button>
        </div>
      </div>
    </div>
  );
}
