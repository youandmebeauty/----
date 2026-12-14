import "server-only"
import { revalidateTag } from "next/cache"
import { Timestamp } from "firebase-admin/firestore"

export async function revalidateProducts(
  action: string,
  meta: Record<string, unknown> = {}
) {
  revalidateTag("products", "default")
  console.info(
    `[products revalidate] action=${action} meta=${JSON.stringify(meta)} time=${new Date().toISOString()}`
  )
}

export async function revalidateCoffrets(
  action: string,
  meta: Record<string, unknown> = {}
) {
  revalidateTag("coffrets", "default")
  console.info(
    `[coffrets revalidate] action=${action} meta=${JSON.stringify(meta)} time=${new Date().toISOString()}`
  )
}

export async function revalidateCoffretsForProducts(
  productIds: string[],
  action: string
) {
  try {
    if (productIds.length > 0) {
      const { adminDb } = await import("@/lib/utils/firebase-admin-util")
      const coffretSnapshots = await Promise.all(
        [...new Set(productIds)].map((id) =>
          adminDb.collection("coffrets").where("productIds", "array-contains", id).get()
        )
      )
      const coffretDocs = new Map(
        coffretSnapshots.flatMap((snapshot) =>
          snapshot.docs.map((doc) => [doc.id, doc] as const)
        )
      )

      await Promise.all(
        [...coffretDocs.values()].map(async (coffretDoc) => {
          const coffret = coffretDoc.data()
          const ids: string[] = Array.isArray(coffret.productIds) ? coffret.productIds : []
          if (ids.length === 0) return

          const productSnapshots = await Promise.all(
            ids.map((id) => adminDb.collection("products").doc(id).get())
          )
          const quantity = Math.min(
            ...productSnapshots.map((snapshot) => snapshot.data()?.quantity ?? 0)
          )
          if (coffret.quantity !== quantity) {
            await coffretDoc.ref.update({
              quantity,
              updatedAt: Timestamp.now(),
            })
          }
        })
      )
    }
  } finally {
    await revalidateCoffrets(action, { productIds })
  }
}

export default revalidateProducts
