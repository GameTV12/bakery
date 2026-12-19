import { getTranslations } from "next-intl/server";
import { saveProduct } from "@/catalog/actions";
import { PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX } from "@/catalog/fields";
import { PHOTO_CHOICES } from "@/catalog/photos";
import { uploadedPhotoId } from "@/db/photos";
import type { ProductDetails } from "@/catalog/service";
import { formatKc } from "@/lib/money";
import { ActionForm } from "./action-form";
import { PhotoField } from "./photo-field";
import { FIELD, NUMBER_FIELD } from "./staff-look";

/** The Product form of the new Product page and the editor: what the owner writes (Czech), the price, the photo. */
export async function ProductForm({
  product,
  categories,
}: {
  /** Null for a new Product. */
  product: ProductDetails | null;
  categories: { id: number; name: string }[];
}) {
  const t = await getTranslations("ProductEditor");
  const tSettings = await getTranslations("Settings");
  const stored = product && {
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    price: formatKc(product.priceMinor),
    photo: product.photo ?? "",
    madeToOrder: product.madeToOrder,
  };

  return (
    <ActionForm
      action={saveProduct}
      labels={{ submit: tSettings("save"), submitting: t("saving"), saved: tSettings("saved") }}
      errors={{
        name: t("errors.name", { max: PRODUCT_NAME_MAX }),
        description: t("errors.description", { max: PRODUCT_DESCRIPTION_MAX }),
        category: t("errors.category"),
        price: t("errors.price"),
        photo: t("errors.photo"),
        madeToOrder: t("errors.madeToOrder"),
        notFound: tSettings("notFound"),
      }}
      className="rounded-xl border border-line bg-card p-4"
    >
      {/* The fields start again from what is stored after a save; after an error they keep what was typed. */}
      <fieldset key={JSON.stringify(stored)} className="space-y-4">
        {product && <input type="hidden" name="id" value={product.id} />}
        <label className="block">
          <span className="font-semibold">{t("name")}</span>
          <input type="text" name="name" defaultValue={stored?.name ?? ""} className={FIELD} />
        </label>
        <label className="block">
          <span className="font-semibold">{t("description")}</span>
          <textarea name="description" rows={3} defaultValue={stored?.description ?? ""} className={FIELD} />
        </label>
        <label className="block">
          <span className="font-semibold">{t("category")}</span>
          <select name="category" defaultValue={stored?.categoryId ?? categories[0]?.id} className={FIELD}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="font-semibold">{t("price")}</span>
          <input type="text" inputMode="decimal" name="price" defaultValue={stored?.price ?? ""} className={NUMBER_FIELD} />
        </label>
        <PhotoField
          stock={PHOTO_CHOICES}
          value={stored?.photo ?? ""}
          currentUpload={stored && uploadedPhotoId(stored.photo) !== null ? stored.photo : null}
          labels={{
            photo: t("photo"),
            none: t("noPhoto"),
            currentUpload: t("currentUpload"),
            upload: t("uploadOwn"),
            hint: t("uploadHint"),
            preview: t("uploadPreview"),
            unreadable: t("uploadUnreadable"),
          }}
        />
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name="madeToOrder" defaultChecked={stored?.madeToOrder ?? false} className="h-6 w-6" />
          <span className="font-semibold">{t("madeToOrder")}</span>
        </label>
        <p className="text-muted">{t("translateHint")}</p>
      </fieldset>
    </ActionForm>
  );
}
