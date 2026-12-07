// Lovrabet runtime resource catalog: centralizes the app code, identity center URL, dataset/BFF identifiers, and return types.
export const APP_CODE = "app-93ad65ae";
export const IDENTITY_DOMAIN = "https://runtime.lovrabet.com/api/auth";

// Product dataset model mapping: datasetCode/tableName come from the platform; alias enables the SDK's models.product access.
export const PRODUCT_MODEL = {
  datasetCode: "42b39cf5f2d73c1280f999bb7fc84eb0",
  tableName: "dataset_22350625",
  name: "Product",
  alias: "product",
} as const;

// Backend Function script names.
export const WORKSPACE_BFF = "getRetailWorkspace";
export const GROWTH_QUALITY_BFF = "retailGrowthQuality";

// Product record shape (maps one-to-one to the dataset fields).
export type Product = {
  id: number;
  record_key: string;
  demo_batch: string;
  name: string;
  category: "aroma" | "care" | "gift" | "accessory";
  unit: string;
  case_pack_qty: number;
  unit_cost_cent: number;
  list_price_cent: number;
  shelf_life_days?: number | null;
  status: "active" | "trial" | "discontinued";
  image_asset_id?: number | null;
};

// Workspace BFF response: filters, data coverage, and the set of operating metrics.
export type RetailWorkspace = {
  filters: { period: string; comparePeriod: string; view: string };
  coverage: { complete: boolean; missing: string[]; partial: string[]; notes: string[] };
  metrics: Record<
    string,
    { value: number | null; unit: string; definition: string; complete: boolean }
  >;
};

// Growth quality BFF response: scene code, scope, coverage, and the set of metrics.
export type GrowthQuality = {
  sceneCode: string;
  scope: { mode: string; period: string; comparePeriod: string; currency: string };
  coverage: { complete: boolean; missing: string[]; partial: string[]; notes: string[] };
  metrics: Record<
    string,
    { value: number | null; unit: string; definition: string; complete: boolean }
  >;
};
