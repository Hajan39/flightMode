/** Plus screen: owner state first, and products refetched once back online. */
import "./helpers/gameMocks";

const mockFetchProducts = jest.fn();
jest.mock("@/utils/analytics", () => ({ captureAnalyticsEvent: jest.fn() }));
jest.mock("@/utils/billing", () => ({
  buySupporterProduct: jest.fn(),
  fetchSupporterProducts: () => mockFetchProducts(),
  PLUS_SKU: "flightmode_plus",
  restorePurchases: jest.fn(),
  subscribePurchaseUpdates: () => () => undefined,
  TIP_SKUS: ["tip_small", "tip_medium", "tip_large"],
}));

import { createElement } from "react";
import { ActivityIndicator } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import PlusScreen from "@/app/plus";
import { useNetworkStore } from "@/store/useNetworkStore";
import { useSupporterStore } from "@/store/useSupporterStore";

let view: ReactTestRenderer;
const open = () =>
  act(async () => {
    view = create(createElement(PlusScreen));
    await Promise.resolve();
  });
const setOnline = (isInternetReachable: boolean) =>
  act(async () => {
    useNetworkStore.setState({ isInternetReachable, type: "WIFI" });
    await Promise.resolve();
  });
const shown = (text: string) => JSON.stringify(view.toJSON()).includes(text);
const spinners = () => view.root.findAllByType(ActivityIndicator).length;

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  mockFetchProducts.mockReset();
  useSupporterStore.setState({ plus: false });
  useNetworkStore.setState({ isInternetReachable: false, type: "NONE" });
});
afterEach(async () => {
  await act(() => view.unmount());
});

test("an owner sees the owned state while the store has not answered", async () => {
  useSupporterStore.setState({ plus: true });
  mockFetchProducts.mockReturnValue(new Promise(() => undefined));
  await open();
  expect(shown("plusOwned")).toBe(true);
  expect(spinners()).toBe(0);
});

test("opened offline: products are fetched again when online, once", async () => {
  mockFetchProducts.mockResolvedValue([]);
  await open();
  expect(shown("plusUnavailable")).toBe(true);
  mockFetchProducts.mockResolvedValue([
    { displayPrice: "$4.99", id: "flightmode_plus" },
  ]);
  await setOnline(true);
  expect(shown("plusBuy(price=$4.99)")).toBe(true);
  await setOnline(false);
  await setOnline(true);
  expect(mockFetchProducts).toHaveBeenCalledTimes(2);
});
