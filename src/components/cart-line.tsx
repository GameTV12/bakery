import Image from "next/image";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH } from "@/db/photos";

/**
 * The pieces of one Cart line that the Cart page (`cart-part.tsx`, a server component) and the Cart widget
 * (`floating-widgets.tsx`, a client one) both draw, so that they cannot drift apart: the thumbnail and the − / + / ×
 * buttons, each in its own form. The buttons are 40px, the least that DESIGN.md §7 asks of a tap target on a phone.
 */

/** The − and + of a line's stepper. */
export const STEPPER_BUTTON =
  "size-10 rounded-full text-lg leading-none text-accent transition-colors duration-150 hover:bg-soft disabled:opacity-40 disabled:hover:bg-transparent";

/** The × that takes a line out. */
export const REMOVE_BUTTON =
  "size-10 shrink-0 rounded-full text-xl leading-none text-muted transition-colors duration-150 hover:bg-soft hover:text-accent";

/** The small photo of a line, or a `soft` block when the Product has none. */
export function LineThumb({ photo }: { photo: string | null }) {
  return photo ? (
    <Image
      src={photo}
      alt=""
      width={PRODUCT_PHOTO_WIDTH}
      height={PRODUCT_PHOTO_HEIGHT}
      unoptimized
      className="h-[33px] w-11 shrink-0 rounded-md object-cover"
    />
  ) : (
    <div aria-hidden="true" className="h-[33px] w-11 shrink-0 rounded-md bg-soft" />
  );
}

/**
 * One button of a line, in its own form. (A button with a function as formAction loses its own name and value, so the
 * quantity travels in a hidden field instead.)
 */
export function LineButton(props: {
  action: (formData: FormData) => void | Promise<void>;
  /** The index of the Cart's part that has the line. */
  cartIndex: number;
  product: number;
  quantity?: number;
  disabled?: boolean;
  /** Accessible name, for a button that shows a symbol. */
  label: string;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <form action={props.action}>
      <input type="hidden" name="cart" value={props.cartIndex} />
      <input type="hidden" name="product" value={props.product} />
      {props.quantity !== undefined && <input type="hidden" name="quantity" value={props.quantity} />}
      <button type="submit" disabled={props.disabled} aria-label={props.label} className={props.className}>
        {props.children}
      </button>
    </form>
  );
}
