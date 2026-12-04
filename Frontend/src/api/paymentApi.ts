import apiClient from "./client";

export interface CheckoutResponse {
  status: string;
  url: string;
  sessionId: string;
}

export const paymentApi = {
  availability: async () => {
    const res = await apiClient.get<{ available: boolean }>(
      "/payment/availability",
    );
    return res.data.available;
  },
  createCheckoutSession: async (
    packageName: "Gold" | "Premium",
  ): Promise<CheckoutResponse> => {
    const res = await apiClient.post<CheckoutResponse>(
      "/payment/process-payment",
      {
        name: packageName,
      },
    );
    return res.data;
  },
};

export default paymentApi;
