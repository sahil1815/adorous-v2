'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  getOrders, 
  createOrder, 
  updateOrderStatus as updateOrderStatusDb,
  UpdateOrderStatusResult,
  UpdateOrderItemProductResult,
  updateOrderPaymentStatus as updateOrderPaymentStatusDb,
  updateOrderCodAmount as updateOrderCodAmountDb,
  updateOrderCourier as updateOrderCourierDb,
  updateInternalNotes as updateInternalNotesDb,
  deleteOrder as deleteOrderDb,
  updateOrderItemQuantity as updateOrderItemQuantityDb,
  updateOrderItemProduct as updateOrderItemProductDb,
  updateOrderTotals as updateOrderTotalsDb,
  updateOrderShippingFee as updateOrderShippingFeeDb
} from '@/app/actions/orderActions';
import { useInventory } from '@/context/InventoryContext';
import { PRODUCTS } from '@/data/catalogue'; // used as fallback if needed

export type OrderStatus =
  | 'pending'
  | 'verified'
  | 'packaging'
  | 'handed_to_courier'
  | 'delivered'
  | 'returned'
  | 'cancelled';

export interface AdminOrderItem {
  id?: string;
  product: {
    id: string;
    name: string;
    category: string;
    slug: string;
    price: number;
    featuredImage: string;
  };
  selectedColor: {
    name: string;
    hex: string;
  };
  selectedSize?: string;
  selectedSet?: string;
  customNote?: string;
  quantity: number;
}

export type PaymentVerificationStatus = 'pending' | 'verified' | 'fake';

export interface AdminOrder {
  orderId: string;
  customerUserId?: string | null;
  createdAt: string;
  status: OrderStatus;
  courierPartner: 'Steadfast Courier' | 'Pathao Courier' | 'CarryBee' | 'RedX' | 'Paperfly' | string | null;
  consignmentId?: string | null;
  customer: {
    fullName: string;
    phone: string;
    email?: string;
    address: string;
    district: string;
    giftNote?: string;
    whatsappUpdates: boolean;
  };
  paymentMethod: string;
  transactionId?: string | null;
  paymentStatus?: PaymentVerificationStatus;
  onlineDiscountAmount?: number | null;
  codAmount?: number;
  items: AdminOrderItem[];
  subtotal: number;
  shippingFee: number;
  discountAmount?: number;
  couponCode?: string;
  grandTotal: number;
  internalNotes?: string;
}

interface OrdersContextType {
  orders: AdminOrder[];
  isLoading: boolean;
  updatingStatusOrderIds: Record<string, boolean>;
  refreshOrders: () => Promise<void>;
  addOrder: (
    order: Omit<AdminOrder, 'status' | 'courierPartner' | 'orderId'> &
      Partial<Pick<AdminOrder, 'status' | 'courierPartner' | 'orderId'>>
  ) => Promise<{ success: boolean; order?: { orderId: string; [key: string]: unknown }; error?: string }>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<UpdateOrderStatusResult>;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentVerificationStatus) => Promise<{ success: boolean; error?: string }>;
  updateOrderCodAmount: (orderId: string, codAmount: number) => Promise<{ success: boolean; error?: string }>;
  updateOrderCourier: (orderId: string, courierPartner: AdminOrder['courierPartner'], consignmentId: string) => Promise<void>;
  updateInternalNotes: (orderId: string, notes: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  updateOrderItemQuantity: (
    orderId: string,
    itemId: string,
    newQuantity: number,
    customGrandTotal?: number,
    customShippingFee?: number
  ) => Promise<{ success: boolean; error?: string }>;
  updateOrderItemProduct: (payload: {
    orderId: string;
    itemId: string;
    newProduct: {
      id: string;
      name: string;
      category?: string;
      slug?: string;
      price: number;
      featuredImage: string;
    };
    newColor: {
      name: string;
      hex: string;
    };
    newSize?: string;
    newSet?: string;
    newQuantity: number;
    customUnitPrice?: number;
    customGrandTotal?: number;
    customShippingFee?: number;
    customNote?: string;
  }) => Promise<UpdateOrderItemProductResult>;
  updateOrderShippingFee: (orderId: string, shippingFee: number, customGrandTotal?: number) => Promise<{ success: boolean; error?: string }>;
  updateOrderTotals: (orderId: string, grandTotal: number, discountAmount?: number, subtotal?: number, shippingFee?: number) => Promise<{ success: boolean; error?: string }>;
  getOrderByIdOrPhone: (query: string) => AdminOrder | undefined;
  resetToSampleOrders: () => void;
}

const OrdersContext = createContext<OrdersContextType | undefined>(undefined);

export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const { syncProductsAfterOrderChange } = useInventory();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingStatusOrderIds, setUpdatingStatusOrderIds] = useState<Record<string, boolean>>({});
  const updatingStatusRef = useRef<Set<string>>(new Set());

  const refreshOrders = async () => {
    // Only fetch admin orders if navigating within /admin
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      // 1. Direct REST endpoint (fast, zero RSC serialization issues)
      const res = await fetch('/api/admin/orders', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          setOrders(data.orders);
          setIsLoading(false);
          return;
        }
      }
    } catch (apiErr) {
      console.warn('[/api/admin/orders] Failed, trying server action fallback:', apiErr);
    }

    try {
      // 2. Server Action fallback
      const dbOrders = await getOrders();
      if (Array.isArray(dbOrders) && dbOrders.length > 0) {
        setOrders(dbOrders as AdminOrder[]);
      }
    } catch (e) {
      console.error('Failed to load orders', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshOrders();
  }, []);

  const addOrder = async (
    orderData: Omit<AdminOrder, 'status' | 'courierPartner' | 'orderId'> &
      Partial<Pick<AdminOrder, 'status' | 'courierPartner' | 'orderId'>>
  ) => {
    const res = await createOrder(orderData);
    if (res.success) {
      await refreshOrders();
    }
    return res;
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderStatus
  ): Promise<UpdateOrderStatusResult> => {
    if (updatingStatusRef.current.has(orderId)) {
      return { success: false, error: 'Status update already in progress for this order.' };
    }

    const currentOrder = orders.find((o) => o.orderId === orderId);
    if (currentOrder?.status === status) {
      return {
        success: true,
        previousStatus: status,
        status,
        stockAdjustment: 'none',
        adjustedUnits: 0,
        affectedProductIds: [],
      };
    }

    updatingStatusRef.current.add(orderId);
    setUpdatingStatusOrderIds((prev) => ({ ...prev, [orderId]: true }));

    // Optimistic update
    setOrders((prev) => prev.map((o) => (o.orderId === orderId ? { ...o, status } : o)));

    try {
      const res = await updateOrderStatusDb(orderId, status);
      if (!res.success) {
        if (currentOrder) {
          setOrders((prev) =>
            prev.map((o) => (o.orderId === orderId ? { ...o, status: currentOrder.status } : o))
          );
        }
        await refreshOrders();
        return res;
      }

      if (res.stockAdjustment && res.stockAdjustment !== 'none') {
        await syncProductsAfterOrderChange(res.affectedProductIds);
      }

      return res;
    } catch (err: any) {
      if (currentOrder) {
        setOrders((prev) =>
          prev.map((o) => (o.orderId === orderId ? { ...o, status: currentOrder.status } : o))
        );
      }
      await refreshOrders();
      return { success: false, error: err?.message || 'Failed to update order status' };
    } finally {
      updatingStatusRef.current.delete(orderId);
      setUpdatingStatusOrderIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  const updateOrderPaymentStatus = async (orderId: string, paymentStatus: PaymentVerificationStatus) => {
    // Optimistic update
    setOrders(prev => prev.map(o => (o.orderId === orderId ? { ...o, paymentStatus } : o)));
    const res = await updateOrderPaymentStatusDb(orderId, paymentStatus);
    if (!res.success) {
      await refreshOrders();
    }
    return res;
  };

  const updateOrderCodAmount = async (orderId: string, codAmount: number) => {
    setOrders(prev => prev.map(o => (o.orderId === orderId ? { ...o, codAmount } : o)));
    const res = await updateOrderCodAmountDb(orderId, codAmount);
    if (!res.success) {
      await refreshOrders();
    }
    return res;
  };

  const updateOrderCourier = async (
    orderId: string,
    courierPartner: AdminOrder['courierPartner'],
    consignmentId: string
  ) => {
    setOrders(prev => prev.map(o => (o.orderId === orderId ? { ...o, courierPartner, consignmentId } : o)));
    if (courierPartner) {
      await updateOrderCourierDb(orderId, courierPartner, consignmentId);
    }
  };

  const updateInternalNotes = async (orderId: string, internalNotes: string) => {
    setOrders(prev => prev.map(o => (o.orderId === orderId ? { ...o, internalNotes } : o)));
    await updateInternalNotesDb(orderId, internalNotes);
  };

  const deleteOrder = async (orderId: string) => {
    setOrders(prev => prev.filter(o => o.orderId !== orderId));
    await deleteOrderDb(orderId);
  };

  const updateOrderItemQuantity = async (
    orderId: string,
    itemId: string,
    newQuantity: number,
    customGrandTotal?: number,
    customShippingFee?: number
  ) => {
    const previousOrder = orders.find((o) => o.orderId === orderId);

    // Optimistic update
    setOrders(prev =>
      prev.map(o => {
        if (o.orderId !== orderId) return o;
        const updatedItems = o.items.map(it => {
          if (it.id === itemId || (!it.id && o.items.length === 1)) {
            return { ...it, quantity: newQuantity };
          }
          return it;
        });
        const newSubtotal = updatedItems.reduce((sum, it) => sum + it.product.price * it.quantity, 0);
        let newDiscount = o.discountAmount;
        if (o.subtotal > 0 && typeof o.discountAmount === 'number' && o.discountAmount > 0) {
          newDiscount = Math.round(newSubtotal * (o.discountAmount / o.subtotal));
        }
        const finalShip = typeof customShippingFee === 'number' ? customShippingFee : o.shippingFee;
        const newGrandTotal =
          typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
            ? customGrandTotal
            : Math.max(0, Math.round(newSubtotal - (newDiscount || 0) + finalShip));
        const isOnline =
          o.paymentMethod?.toLowerCase().includes('online') ||
          o.paymentMethod?.toLowerCase().includes('bkash');

        return {
          ...o,
          items: updatedItems,
          subtotal: newSubtotal,
          discountAmount: newDiscount,
          shippingFee: finalShip,
          grandTotal: newGrandTotal,
          codAmount: isOnline ? 0 : newGrandTotal,
        };
      })
    );

    const res = await updateOrderItemQuantityDb(orderId, itemId, newQuantity, customGrandTotal, customShippingFee);
    if (res.success) {
      await Promise.all([refreshOrders(), syncProductsAfterOrderChange()]);
    } else {
      if (previousOrder) {
        setOrders(prev => prev.map(o => (o.orderId === orderId ? previousOrder : o)));
      }
      await refreshOrders();
    }
    return res;
  };

  const updateOrderItemProduct = async (payload: {
    orderId: string;
    itemId: string;
    newProduct: {
      id: string;
      name: string;
      category?: string;
      slug?: string;
      price: number;
      featuredImage: string;
    };
    newColor: {
      name: string;
      hex: string;
    };
    newSize?: string;
    newSet?: string;
    newQuantity: number;
    customUnitPrice?: number;
    customGrandTotal?: number;
    customShippingFee?: number;
    customNote?: string;
  }): Promise<UpdateOrderItemProductResult> => {
    const { orderId, itemId, newProduct, newColor, newSize, newSet, newQuantity, customUnitPrice, customGrandTotal, customShippingFee, customNote } = payload;
    const unitPrice = typeof customUnitPrice === 'number' && !isNaN(customUnitPrice) ? customUnitPrice : newProduct.price;
    const previousOrder = orders.find((o) => o.orderId === orderId);

    // Optimistic update
    setOrders(prev =>
      prev.map(o => {
        if (o.orderId !== orderId) return o;
        const updatedItems = o.items.map((it, idx) => {
          if (it.id === itemId || (!it.id && (itemId === `item-${idx}` || o.items.length === 1))) {
            return {
              ...it,
              product: {
                id: newProduct.id,
                name: newProduct.name,
                category: newProduct.category || '',
                slug: newProduct.slug || '',
                price: unitPrice,
                featuredImage: newProduct.featuredImage,
              },
              selectedColor: {
                name: newColor.name,
                hex: newColor.hex,
              },
              selectedSize: newSize || undefined,
              selectedSet: newSet !== undefined ? (newSet || undefined) : it.selectedSet,
              customNote: customNote !== undefined ? customNote : it.customNote,
              quantity: newQuantity,
            };
          }
          return it;
        });

        const newSubtotal = updatedItems.reduce((sum, it) => sum + it.product.price * it.quantity, 0);
        let newDiscount = o.discountAmount;
        if (o.subtotal > 0 && typeof o.discountAmount === 'number' && o.discountAmount > 0) {
          newDiscount = Math.round(newSubtotal * (o.discountAmount / o.subtotal));
        }
        const finalShip = typeof customShippingFee === 'number' ? customShippingFee : o.shippingFee;
        const newGrandTotal =
          typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
            ? customGrandTotal
            : Math.max(0, Math.round(newSubtotal - (newDiscount || 0) + finalShip));
        const isOnline =
          o.paymentMethod?.toLowerCase().includes('online') ||
          o.paymentMethod?.toLowerCase().includes('bkash');

        return {
          ...o,
          items: updatedItems,
          subtotal: newSubtotal,
          discountAmount: newDiscount,
          shippingFee: finalShip,
          grandTotal: newGrandTotal,
          codAmount: isOnline ? 0 : newGrandTotal,
        };
      })
    );

    const res = await updateOrderItemProductDb(payload);
    if (res.success) {
      await Promise.all([refreshOrders(), syncProductsAfterOrderChange(res.affectedProductIds)]);
    } else {
      if (previousOrder) {
        setOrders(prev => prev.map(o => (o.orderId === orderId ? previousOrder : o)));
      }
      await refreshOrders();
    }
    return res;
  };

  const updateOrderShippingFee = async (
    orderId: string,
    shippingFee: number,
    customGrandTotal?: number
  ) => {
    const fee = Math.max(0, shippingFee);
    setOrders(prev =>
      prev.map(o => {
        if (o.orderId !== orderId) return o;
        const calculatedGrandTotal = Math.max(0, Math.round(o.subtotal - (o.discountAmount || 0) + fee));
        const finalGrandTotal =
          typeof customGrandTotal === 'number' && !isNaN(customGrandTotal) && customGrandTotal >= 0
            ? customGrandTotal
            : calculatedGrandTotal;
        return {
          ...o,
          shippingFee: fee,
          grandTotal: finalGrandTotal,
        };
      })
    );
    const res = await updateOrderShippingFeeDb(orderId, fee, customGrandTotal);
    if (res.success) {
      await refreshOrders();
    }
    return res;
  };

  const updateOrderTotals = async (
    orderId: string,
    grandTotal: number,
    discountAmount?: number,
    subtotal?: number,
    shippingFee?: number
  ) => {
    setOrders(prev =>
      prev.map(o => {
        if (o.orderId !== orderId) return o;
        return {
          ...o,
          grandTotal,
          ...(typeof discountAmount === 'number' ? { discountAmount } : {}),
          ...(typeof subtotal === 'number' ? { subtotal } : {}),
          ...(typeof shippingFee === 'number' ? { shippingFee } : {}),
        };
      })
    );
    const res = await updateOrderTotalsDb(orderId, grandTotal, discountAmount, subtotal, shippingFee);
    if (res.success) {
      await refreshOrders();
    }
    return res;
  };

  const getOrderByIdOrPhone = (query: string): AdminOrder | undefined => {
    const clean = query.trim().toLowerCase();
    return orders.find(
      (o) =>
        o.orderId.toLowerCase() === clean ||
        o.customer.phone.toLowerCase().includes(clean) ||
        (o.consignmentId && o.consignmentId.toLowerCase() === clean)
    );
  };

  const resetToSampleOrders = () => {
    // No-op for DB version, or implement a reset DB script
    console.log('Reset to sample orders disabled in DB mode');
  };

  return (
    <OrdersContext.Provider
      value={{
        orders,
        isLoading,
        updatingStatusOrderIds,
        refreshOrders,
        addOrder,
        updateOrderStatus,
        updateOrderPaymentStatus,
        updateOrderCodAmount,
        updateOrderCourier,
        updateInternalNotes,
        deleteOrder,
        updateOrderItemQuantity,
        updateOrderItemProduct,
        updateOrderShippingFee,
        updateOrderTotals,
        getOrderByIdOrPhone,
        resetToSampleOrders,
      }}
    >
      {children}
    </OrdersContext.Provider>
  );
}

export function useOrders(): OrdersContextType {
  const context = useContext(OrdersContext);
  if (!context) {
    return {
      orders: [],
      isLoading: false,
      updatingStatusOrderIds: {},
      refreshOrders: async () => {},
      addOrder: async () => ({ success: false }),
      updateOrderStatus: async () => ({ success: false }),
      updateOrderPaymentStatus: async () => ({ success: false }),
      updateOrderCodAmount: async () => ({ success: false }),
      updateOrderCourier: async () => {},
      updateInternalNotes: async () => {},
      deleteOrder: async () => {},
      updateOrderItemQuantity: async () => ({ success: false }),
      updateOrderItemProduct: async () => ({ success: false }),
      updateOrderShippingFee: async () => ({ success: false }),
      updateOrderTotals: async () => ({ success: false }),
      getOrderByIdOrPhone: () => undefined,
      resetToSampleOrders: () => {},
    };
  }
  return context;
}
