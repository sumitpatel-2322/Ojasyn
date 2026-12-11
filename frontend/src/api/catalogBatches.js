import { apiClient } from "./client";

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      out[key] = typeof val === "string" ? val.trim() : val;
    }
  });
  return out;
}

// --- Products (C1) ---

export function listProducts({
  status,
  site_id,
  search,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({ status, site_id, search, page, page_size });
  return apiClient.get("/products", { params }).then((r) => r.data);
}

export function createProduct(payload) {
  return apiClient.post("/products", payload).then((r) => r.data);
}

export function getProduct(productId) {
  return apiClient.get(`/products/${productId}`).then((r) => r.data);
}

export function updateProduct(productId, payload) {
  return apiClient.patch(`/products/${productId}`, payload).then((r) => r.data);
}

export function changeProductStatus(productId, payload) {
  return apiClient.post(`/products/${productId}/status`, payload).then((r) => r.data);
}

export function listProductAuthorizations(productId) {
  return apiClient.get(`/products/${productId}/authorizations`).then((r) => r.data);
}

export function addProductAuthorization(productId, payload) {
  return apiClient
    .post(`/products/${productId}/authorizations`, payload)
    .then((r) => r.data);
}

export function listProductMaterials(productId) {
  return apiClient.get(`/products/${productId}/materials`).then((r) => r.data);
}

export function addProductMaterial(productId, payload) {
  return apiClient.post(`/products/${productId}/materials`, payload).then((r) => r.data);
}

// --- Materials & Supplier Lots (C2) ---

export function listMaterials({
  material_type,
  status,
  search,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({ material_type, status, search, page, page_size });
  return apiClient.get("/materials", { params }).then((r) => r.data);
}

export function createMaterial(payload) {
  return apiClient.post("/materials", payload).then((r) => r.data);
}

export function getMaterial(materialId) {
  return apiClient.get(`/materials/${materialId}`).then((r) => r.data);
}

export function updateMaterial(materialId, payload) {
  return apiClient.patch(`/materials/${materialId}`, payload).then((r) => r.data);
}

export function changeMaterialStatus(materialId, payload) {
  return apiClient.post(`/materials/${materialId}/status`, payload).then((r) => r.data);
}

export function listSupplierLots({
  material_id,
  lot_status,
  site_id,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({ material_id, lot_status, site_id, page, page_size });
  return apiClient.get("/supplier-lots", { params }).then((r) => r.data);
}

export function createSupplierLot(payload) {
  return apiClient.post("/supplier-lots", payload).then((r) => r.data);
}

export function getSupplierLot(lotId) {
  return apiClient.get(`/supplier-lots/${lotId}`).then((r) => r.data);
}

export function changeSupplierLotStatus(lotId, payload) {
  return apiClient.post(`/supplier-lots/${lotId}/status`, payload).then((r) => r.data);
}

// --- Batches & Traceability (C3 / C7) ---

export function listBatches({
  site_id,
  product_id,
  batch_status,
  quality_review_status,
  batch_number,
  q,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    site_id,
    product_id,
    batch_status,
    quality_review_status,
    batch_number,
    q,
    page,
    page_size,
  });
  return apiClient.get("/batches", { params }).then((r) => r.data);
}

export function createBatch(payload) {
  return apiClient.post("/batches", payload).then((r) => r.data);
}

export function getBatchDetail(batchId) {
  return apiClient.get(`/batches/${batchId}`).then((r) => r.data);
}

export function updateBatch(batchId, payload) {
  return apiClient.patch(`/batches/${batchId}`, payload).then((r) => r.data);
}

export function transitionBatchStatus(batchId, payload) {
  return apiClient.post(`/batches/${batchId}/status`, payload).then((r) => r.data);
}

export function decideBatchDisposition(batchId, payload) {
  return apiClient.post(`/batches/${batchId}/disposition`, payload).then((r) => r.data);
}

export function listBatchMaterials(batchId) {
  return apiClient.get(`/batches/${batchId}/materials`).then((r) => r.data);
}

export function consumeBatchMaterial(batchId, payload) {
  return apiClient.post(`/batches/${batchId}/materials`, payload).then((r) => r.data);
}

export function verifyBatchMaterial(batchId, consumptionId, payload = {}) {
  return apiClient
    .post(`/batches/${batchId}/materials/${consumptionId}/verify`, payload)
    .then((r) => r.data);
}

export function linkBatchRelationship(batchId, payload) {
  return apiClient.post(`/batches/${batchId}/relationships`, payload).then((r) => r.data);
}

export function linkBatchDocument(batchId, payload) {
  return apiClient.post(`/batches/${batchId}/documents`, payload).then((r) => r.data);
}

export function getBatchTraceability(batchId) {
  return apiClient.get(`/batches/${batchId}/traceability`).then((r) => r.data);
}

export function getBatchGenealogy(batchId) {
  return apiClient.get(`/batches/${batchId}/genealogy`).then((r) => r.data);
}

export function getBatchMovements(batchId) {
  return apiClient.get(`/distribution/batches/${batchId}/movements`).then((r) => r.data);
}

// --- Permission-Safe Lookups ---

export function listSites(orgId, { page = 1, page_size = 50 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/sites`, { params: cleanParams({ page, page_size }) })
    .then((r) => r.data);
}

export function listPartners({ page = 1, page_size = 100 } = {}) {
  return apiClient
    .get("/partners", { params: cleanParams({ page, page_size }) })
    .then((r) => r.data);
}

export function listDocuments({ page = 1, page_size = 100 } = {}) {
  return apiClient
    .get("/documents", { params: cleanParams({ page, page_size }) })
    .then((r) => r.data);
}

export function listActiveMemberships(orgId, { page = 1, page_size = 100 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/memberships`, {
      params: cleanParams({ status: "ACTIVE", page, page_size }),
    })
    .then((r) => r.data);
}
