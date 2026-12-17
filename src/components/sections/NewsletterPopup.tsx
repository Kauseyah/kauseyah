"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Feather, Sparkles, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { subscribeToNewsletter } from "@/app/actions/newsletter-actions";

const POPUP_DISMISSED_KEY = "kauseyah_newsletter_popup_dismissed_v1";
const POPUP_SUBSCRIBED_KEY = "kauseyah_newsletter_subscribed_v1";
const POPUP_DELAY_MS = 5000;

export default function NewsletterPopup() {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [loadTime, setLoadTime] = useState(0);

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setLoadTime(Date.now());

    try {
      const alreadySubscribed = localStorage.getItem(POPUP_SUBSCRIBED_KEY);
      const dismissedAt = localStorage.getItem(POPUP_DISMISSED_KEY);
      if (alreadySubscribed) return;

      if (dismissedAt) {
        const elapsed = Date.now() - Number(dismissedAt);
        // Re-prompt only after 7 days if previously dismissed
        if (!Number.isNaN(elapsed) && elapsed < 7 * 24 * 60 * 60 * 1000) {
          return;
        }
      }
    } catch {
      // Ignore storage access errors
    }

    const timer = setTimeout(() => {
      setIsOpen(true);
      setLoadTime(Date.now());
    }, POPUP_DELAY_MS);

    return () => clearTimeout(timer);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(POPUP_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim()) {
      setErrorMessage("Please provide your email address.");
      return;
    }

    if (!consent) {
      setErrorMessage("Please check the box to confirm you wish to receive the Journal.");
      return;
    }

    setLoading(true);
    try {
      const res = await subscribeToNewsletter({
        email,
        firstName: firstName.trim() || undefined,
        consent,
        honeypot,
        loadTime,
      });

      if (res.error) {
        setErrorMessage(res.error);
      } else {
        setSuccessMessage(res.message || "Thank you for subscribing to The Kauseyah Craft Journal.");
        try {
          localStorage.setItem(POPUP_SUBSCRIBED_KEY, "true");
        } catch {
          // Ignore storage access errors
        }
        setEmail("");
        setFirstName("");
        setConsent(false);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="newsletter-popup-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={handleClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-3xl bg-[#FFF9F4] border border-[#EADDCF] shadow-2xl p-6 sm:p-9 text-[#1A1412] font-body"
          >
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close newsletter popup"
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#665D59] hover:text-[#1A1412] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FAF4ED] border border-[#D95D1E]/25 text-[#D95D1E] text-[11px] font-semibold uppercase tracking-widest mb-4">
                <Feather size={13} />
                <span>The Kauseyah Craft Journal</span>
              </div>

              <h2
                id="newsletter-popup-title"
                className="font-display text-3xl sm:text-4xl text-[#1A1412] font-normal tracking-tight leading-tight mb-2"
              >
                Stories woven by{" "}
                <span className="italic font-light text-[#D95D1E]">hands.</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#665D59] max-w-md mx-auto leading-relaxed">
                Join our circle for artisan chronicles, heirloom handloom drops, and early access to limited tribal weaves.
              </p>
            </div>

            {successMessage ? (
              <div className="py-5 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={26} />
                </div>
                <h3 className="font-display text-2xl text-[#1A1412]">Welcome to the Journal</h3>
                <p className="text-xs sm:text-sm text-[#665D59] max-w-sm mx-auto leading-relaxed">
                  {successMessage}
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="mt-2 inline-flex items-center justify-center bg-[#1A1412] hover:bg-[#D95D1E] text-white text-xs font-bold uppercase tracking-widest px-6 py-2.5 rounded-full transition-colors cursor-pointer"
                >
                  Continue Exploring
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Honeypot */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="popup_craft_hp">Do not fill this field</label>
                  <input
                    type="text"
                    id="popup_craft_hp"
                    name="popup_craft_hp"
                    tabIndex={-1}
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                <div>
                  <label htmlFor="popup_first_name" className="block text-[11px] font-bold uppercase tracking-wider text-[#665D59] mb-1">
                    First Name <span className="text-stone-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="popup_first_name"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Aditi"
                    disabled={loading}
                    className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] px-4 py-2.5 rounded-xl text-[#1A1412] text-sm outline-none transition-colors placeholder-stone-400"
                  />
                </div>

                <div>
                  <label htmlFor="popup_email" className="block text-[11px] font-bold uppercase tracking-wider text-[#665D59] mb-1">
                    Email Address <span className="text-[#D95D1E]">*</span>
                  </label>
                  <input
                    id="popup_email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aditi@example.com"
                    disabled={loading}
                    className="w-full bg-white border border-[#E0D5C7] focus:border-[#D95D1E] px-4 py-2.5 rounded-xl text-[#1A1412] text-sm outline-none transition-colors placeholder-stone-400 font-medium"
                  />
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    disabled={loading}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#D95D1E] focus:ring-[#D95D1E] accent-[#D95D1E] cursor-pointer"
                  />
                  <span className="text-[11.5px] text-[#665D59] leading-relaxed select-none group-hover:text-[#1A1412]">
                    I agree to receive <strong className="text-[#1A1412] font-semibold">The Kauseyah Craft Journal</strong> and occasional stories celebrating Indian handloom arts. Unsubscribe anytime.
                  </span>
                </label>

                {errorMessage && (
                  <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#1A1412] hover:bg-[#D95D1E] text-white py-3 px-6 rounded-full font-bold uppercase tracking-widest text-xs transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Subscribing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} className="text-[#D4A359]" />
                      <span>Join The Craft Journal</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
