import { NextRequest, NextResponse } from "next/server"
import type { Coffret } from "@/lib/models/models"
import { notifyCoffretIndexing } from "@/lib/services/google-indexing-service"
import { generateSlug } from "@/lib/urls/product-url"
import { verifyAdminToken } from "@/lib/utils/auth-utils"
import { revalidateCoffrets } from "@/lib/utils/revalidate-util"

const COFFRETS_COLLECTION = "coffrets"

export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> } // ✅ params is now a Promise
) {
    try {
        const auth = await verifyAdminToken(request)
        if (!auth.valid) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        }
        const { id } = await params // ✅ await params
        const updates: Partial<Omit<Coffret, "id" | "createdAt">> = await request.json()

        if (!id) {
            return NextResponse.json(
                { error: "Coffret ID is required" },
                { status: 400 }
            )
        }

        // Validate updates
        if (updates.price !== undefined && updates.price < 0) {
            return NextResponse.json(
                { error: "Price cannot be negative" },
                { status: 400 }
            )
        }
        if (updates.productIds !== undefined && (!Array.isArray(updates.productIds) || updates.productIds.length === 0)) {
            return NextResponse.json(
                { error: "At least one product is required" },
                { status: 400 }
            )
        }

        const { adminDb } = await import("@/lib/utils/firebase-admin-util")

        // Remove undefined values
        const cleanUpdates = Object.fromEntries(
            Object.entries(updates).filter(([_, v]) => v !== undefined)
        )

        // If productIds are being updated, recompute originalPrice and quantity
        if (updates.productIds !== undefined) {
            try {
                const { getProductById } = await import("@/lib/services/product-service")
                const proms = (updates.productIds || []).map((pid: string) => getProductById(pid))
                const products = await Promise.all(proms)
                const originalPrice = products.reduce((sum, p) => sum + (p?.price ?? 0), 0)
                ;(cleanUpdates as any).originalPrice = originalPrice

                // Compute quantity as minimum stock among selected products
                const stocks = products.map(p => p?.quantity ?? 0)
                const computedQuantity = stocks.length > 0 ? Math.min(...stocks) : 0
                ;(cleanUpdates as any).quantity = computedQuantity
            } catch (err) {
                console.error("Failed computing originalPrice/quantity during updateCoffret:", err)
            }
        }

        await adminDb.collection(COFFRETS_COLLECTION).doc(id).update({
            ...cleanUpdates,
            updatedAt: new Date()
        })

        // Fetch the updated document
        const docSnap = await adminDb.collection(COFFRETS_COLLECTION).doc(id).get()
        if (!docSnap.exists) {
            return NextResponse.json(
                { error: "Coffret not found after update" },
                { status: 404 }
            )
        }

        const updatedCoffret = JSON.parse(
            JSON.stringify({
                id: docSnap.id,
                ...docSnap.data()
            })
        ) as Coffret

        // Revalidate the coffrets cache
        await revalidateCoffrets("update", { id })

        // Notify Google Indexing API (fire-and-forget)
        const slug = generateSlug(updatedCoffret.name)
        notifyCoffretIndexing(id, slug, "URL_UPDATED").catch(() => {})

        return NextResponse.json(updatedCoffret)
    } catch (error) {
        console.error("Error updating coffret:", error)
        return NextResponse.json(
            { error: "Failed to update coffret" },
            { status: 500 }
        )
    }
}

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> } // ✅ params is now a Promise
) {
    try {
        const auth = await verifyAdminToken(request)
        if (!auth.valid) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
        }
        const { id } = await params // ✅ await params

        if (!id) {
            return NextResponse.json(
                { error: "Coffret ID is required" },
                { status: 400 }
            )
        }

        const { adminDb } = await import("@/lib/utils/firebase-admin-util")

        // Fetch coffret data before deleting (for indexing notification)
        const coffretDoc = await adminDb.collection(COFFRETS_COLLECTION).doc(id).get()
        const coffretName = coffretDoc.data()?.name || ""

        await adminDb.collection(COFFRETS_COLLECTION).doc(id).delete()

        // Revalidate the coffrets cache
        await revalidateCoffrets("delete", { id })

        // Notify Google Indexing API of removal (fire-and-forget)
        const slug = generateSlug(coffretName)
        notifyCoffretIndexing(id, slug, "URL_DELETED").catch(() => {})

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error("Error deleting coffret:", error)
        return NextResponse.json(
            { error: "Failed to delete coffret" },
            { status: 500 }
        )
    }
}