"use client";

import React, { useState } from "react";
import { X, Upload, CheckCircle2, AlertCircle, Loader2, Sparkles, ImagePlus } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import {
  createCustomOrderReferenceUploadUrl,
  submitCustomOrderRequest,
} from "@/app/actions/custom-order-actions";

interface CustomOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: {
    id: string;
    name: string;
    customizationInstructions?: string;
    customizationOptions?: string[];
    allowReferenceImage?: boolean;
    customMinQuantity?: number;
    customEstimatedProductionDays?: number;
    isInternationalShippingAvailable?: boolean;
  };
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB

export default function CustomOrderModal({
  isOpen,
  onClose,
  product,
}: CustomOrderModalProps) {
  const minQty = product.customMinQuantity && product.customMinQuantity >= 1 ? product.customMinQuantity : 1;
  const allowImages = product.allowReferenceImage !== false;

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [quantity, setQuantity] = useState(minQty);
  const [customizationDescription, setCustomizationDescription] = useState("");
  const [preferredSize, setPreferredSize] = useState("");
  const [preferredColor, setPreferredColor] = useState("");
  const [preferredDesign, setPreferredDesign] = useState("");
  const [preferredMaterial, setPreferredMaterial] = useState("");
  const [otherSpecifications, setOtherSpecifications] = useState("");
  const [destinationCountry, setDestinationCountry] = useState("IN");

  const [uploadedPaths, setUploadedPaths] = useState<string[]>([]);
  const [uploadedNames, setUploadedNames] = useState<string[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    if (uploadedPaths.length + files.length > 5) {
      setErrorMsg("You can upload up to 5 reference images.");
      return;
    }

    setErrorMsg(null);
    setIsUploadingImages(true);

    try {
      const supabase = createClient();
      const newPaths: string[] = [];
      const newNames: string[] = [];

      for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
          throw new Error(`Unsupported file type for ${file.name}. Use JPEG, PNG, or WebP.`);
        }
        if (file.size > MAX_IMAGE_SIZE) {
          throw new Error(`${file.name} exceeds the 10MB file size limit.`);
        }

        const authRes = await createCustomOrderReferenceUploadUrl(
          product.id,
          file.name,
          file.type,
          file.size
        );
        if (authRes.error || !authRes.path || !authRes.token) {
          throw new Error(authRes.error || "Failed to authorize reference upload.");
        }

        const { error: uploadErr } = await supabase.storage
          .from("custom-order-references")
          .uploadToSignedUrl(authRes.path, authRes.token, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(`Upload failed for ${file.name}: ${uploadErr.message}`);
        }

        newPaths.push(authRes.path);
        newNames.push(file.name);
      }

      setUploadedPaths((prev) => [...prev, ...newPaths]);
      setUploadedNames((prev) => [...prev, ...newNames]);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to upload reference image.");
    } finally {
      setIsUploadingImages(false);
    }
  };

  const removeUploadedImage = (idx: number) => {
    setUploadedPaths((prev) => prev.filter((_, i) => i !== idx));
    setUploadedNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploadingImages) return;

    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await submitCustomOrderRequest({
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        product_id: product.id,
        quantity,
        customization_description: customizationDescription,
        preferred_size: preferredSize || null,
        preferred_color: preferredColor || null,
        preferred_design: preferredDesign || null,
        preferred_material: preferredMaterial || null,
        other_specifications: otherSpecifications || null,
        reference_images: uploadedPaths,
        destination_country: destinationCountry,
      });

      if (res.error || !res.requestNumber) {
        setErrorMsg(res.error || "Could not submit customization request.");
      } else {
        setSubmittedRef(res.requestNumber);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-order-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-[#FFF9F4] border border-[#EADDCF] rounded-3xl shadow-2xl p-6 sm:p-8 my-8 text-[#1A1412] font-body max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customization modal"
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-stone-500 hover:text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {submittedRef ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 size={28} />
            </div>
            <h2 className="font-display text-3xl text-[#111111]">
              Customization Request Received
            </h2>
            <p className="text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
              Your request for <strong>{product.name}</strong> has been recorded. No payment has been charged yet — our team will review your requirements and send a quotation to your email.
            </p>
            <div className="inline-block px-4 py-2 rounded-xl bg-white border border-[#EADDCF] text-xs font-mono font-bold text-[#D95D1E]">
              Reference ID: {submittedRef}
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="bg-[#111111] hover:bg-[#D95D1E] text-white px-7 py-3 rounded-full text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF4ED] border border-[#D95D1E]/25 text-[#D95D1E] text-[10px] font-bold uppercase tracking-widest mb-2">
                <Sparkles size={12} />
                <span>Custom Order Request</span>
              </div>
              <h2
                id="custom-order-modal-title"
                className="font-display text-2xl sm:text-3xl text-[#111111]"
              >
                Personalize {product.name}
              </h2>
              {product.customizationInstructions && (
                <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                  {product.customizationInstructions}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Full Name <span className="text-[#D95D1E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Aditi Sharma"
                  className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Email Address <span className="text-[#D95D1E]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="aditi@example.com"
                  className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Phone / WhatsApp <span className="text-[#D95D1E]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                  Quantity (Min: {minQty}) <span className="text-[#D95D1E]">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={minQty}
                  max={10000}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(minQty, parseInt(e.target.value, 10) || minQty))}
                  className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                Customization Description <span className="text-[#D95D1E]">*</span>
              </label>
              <textarea
                required
                rows={3}
                minLength={10}
                value={customizationDescription}
                onChange={(e) => setCustomizationDescription(e.target.value)}
                placeholder="Describe your desired weave, motif, sizing, colour palette, or gifting notes..."
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl p-3 text-sm outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={preferredSize}
                onChange={(e) => setPreferredSize(e.target.value)}
                placeholder="Preferred Size (Optional)"
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <input
                type="text"
                value={preferredColor}
                onChange={(e) => setPreferredColor(e.target.value)}
                placeholder="Preferred Colour (Optional)"
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <input
                type="text"
                value={preferredDesign}
                onChange={(e) => setPreferredDesign(e.target.value)}
                placeholder="Preferred Design / Motif (Optional)"
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <input
                type="text"
                value={preferredMaterial}
                onChange={(e) => setPreferredMaterial(e.target.value)}
                placeholder="Preferred Material / Fabric (Optional)"
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={otherSpecifications}
                onChange={(e) => setOtherSpecifications(e.target.value)}
                placeholder="Additional Specifications (Optional)"
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              />
              <select
                value={destinationCountry}
                onChange={(e) => setDestinationCountry(e.target.value)}
                className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] rounded-xl px-3.5 py-2 text-xs outline-none"
              >
                <option value="IN">Delivery Destination: India (Domestic)</option>
                {product.isInternationalShippingAvailable && (
                  <option value="INTL">International Delivery Enquiry</option>
                )}
              </select>
            </div>

            {allowImages && (
              <div className="bg-white border border-dashed border-[#D95D1E]/40 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                    <ImagePlus size={15} className="text-[#D95D1E]" />
                    Reference Images (Optional, max 5)
                  </span>
                  <label className="text-xs font-bold text-[#D95D1E] hover:underline cursor-pointer flex items-center gap-1">
                    {isUploadingImages ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload size={13} />
                        <span>Upload Photos</span>
                      </>
                    )}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      disabled={isUploadingImages}
                      className="hidden"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-stone-500">
                  JPEG, PNG, or WebP (max 10MB each). Stored privately for artisan review only.
                </p>
                {uploadedNames.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {uploadedNames.map((fname, idx) => (
                      <span
                        key={`${fname}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF8F3] border border-[#EADDCF] text-[11px] text-stone-700"
                      >
                        <span className="truncate max-w-[160px]">{fname}</span>
                        <button
                          type="button"
                          onClick={() => removeUploadedImage(idx)}
                          className="text-stone-400 hover:text-red-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider text-stone-600 hover:bg-black/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isUploadingImages}
                className="bg-[#111111] hover:bg-[#D95D1E] text-white px-7 py-3 rounded-full text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                <span>{isSubmitting ? "Submitting..." : "Submit Request"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
