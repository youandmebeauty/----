// Example API route: app/api/products/[id]/stock/route.ts
import { NextRequest, NextResponse } from "next/server"
import {
  revalidateCoffretsForProducts,
  revalidateProducts,
} from "@/lib/utils/revalidate-util"
import { adminDb } from "@/lib/utils/firebase-admin-util"
import { verifyAdminToken } from "@/lib/utils/auth-utils"

const PRODUCTS_COLLECTION = "products"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminToken(request)
    if (!auth.valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const { id } = await params
    const { quantity } = await request.json()

    if (typeof quantity !== "number" || quantity < 0) {
      return NextResponse.json(
        { error: "Invalid quantity" },
        { status: 400 }
      )
    }

    const productRef = adminDb.collection(PRODUCTS_COLLECTION).doc(id)
    const productDoc = await productRef.get()

    if (!productDoc.exists) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      )
    }

    // Update the stock
    await productRef.update({ quantity })

    // Revalidate products cache and record an audit log
    await revalidateProducts("stock-update", { id })

    await revalidateCoffretsForProducts([id], "product-stock-update")

    return NextResponse.json({ success: true, quantity })
  } catch (error) {
    console.error("Error updating product stock:", error)
    return NextResponse.json(
      { error: "Failed to update product stock" },
      { status: 500 }
    )
  }
}