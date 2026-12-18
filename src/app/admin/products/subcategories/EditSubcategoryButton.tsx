"use client";

import { Pencil, X } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateSubcategory } from "@/app/actions/subcategories";
import toast from "react-hot-toast";

interface EditSubcategoryButtonProps {
  subcategory: {
    id: string;
    name: string;
    slug: string;
    category_id: string;
  };
  categories: Array<{
    id: string;
    name: string;
  }>;
}

export default function EditSubcategoryButton({
  subcategory,
  categories,
}: EditSubcategoryButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(subcategory.name);
  const [slug, setSlug] = useState(subcategory.slug);
  const [categoryId, setCategoryId] = useState(subcategory.category_id);

  const openModal = () => {
    setName(subcategory.name);
    setSlug(subcategory.slug);
    setCategoryId(subcategory.category_id);
    setIsOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Subcategory name is required");
      return;
    }
    if (!categoryId) {
      toast.error("Category is required");
      return;
    }

    startTransition(async () => {
      try {
        const result = await updateSubcategory(subcategory.id, {
          name: name.trim(),
          slug: slug.trim(),
          category_id: categoryId,
        });
        if (result?.error) {
          toast.error(result.error);
        } else {
          toast.success("Subcategory updated successfully");
          setIsOpen(false);
          router.refresh();
        }
      } catch {
        toast.error("Failed to update subcategory");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="text-slate-400 hover:text-orange-400 hover:bg-slate-800 transition-colors p-2 rounded-lg"
        title="Edit"
        aria-label={`Edit ${subcategory.name}`}
      >
        <Pencil size={16} />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`edit-subcat-${subcategory.id}`}
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-left">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <h3 id={`edit-subcat-${subcategory.id}`} className="text-lg font-bold text-white">
                Edit Subcategory
              </h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isPending}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Category *
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  disabled={isPending}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all text-sm text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={isPending}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all text-sm text-white placeholder-slate-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Slug
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  disabled={isPending}
                  placeholder="Leave empty to auto-generate from name"
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all text-sm text-white placeholder-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isPending}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-orange-600 hover:bg-orange-500 disabled:opacity-50 transition-colors"
                >
                  {isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
