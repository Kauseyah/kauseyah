"use client";

import { Pencil, X } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateCategory } from "@/app/actions/categories";
import toast from "react-hot-toast";

interface EditCategoryButtonProps {
  category: {
    id: string;
    name: string;
    slug: string;
  };
}

export default function EditCategoryButton({ category }: EditCategoryButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);

  const openModal = () => {
    setName(category.name);
    setSlug(category.slug);
    setIsOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }

    startTransition(async () => {
      try {
        const result = await updateCategory(category.id, {
          name: name.trim(),
          slug: slug.trim(),
        });
        if (result?.error) {
          toast.error(result.error);
        } else {
          toast.success("Category updated successfully");
          setIsOpen(false);
          router.refresh();
        }
      } catch {
        toast.error("Failed to update category");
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
        aria-label={`Edit ${category.name}`}
      >
        <Pencil size={16} />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`edit-cat-${category.id}`}
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-left">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-800">
              <h3 id={`edit-cat-${category.id}`} className="text-lg font-bold text-white">
                Edit Category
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
