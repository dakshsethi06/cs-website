import api from "./api";
import entityService from "./entityService";

/**
 * Dashboard Service
 * 
 * Dashboard widgets now use backend APIs while page-level inventory
 * now uses its own backend endpoint as well.
 */

export const dashboardService = {
  /**
   * Fetch all dashboard stats (top cards)
   * Backend endpoint: GET /api/dashboard/stats
   */
  async getStats() {
    return api.get("/dashboard/stats");
  },

  /**
   * Fetch room utilization data
   * Backend endpoint: GET /api/dashboard/room-utilization
   */
  async getRoomUtilization() {
    return api.get("/dashboard/room-utilization");
  },

  /**
   * Fetch payment alerts
   * Backend endpoint: GET /api/dashboard/payment-alerts
   */
  async getPaymentAlerts() {
    return api.get("/dashboard/payment-alerts");
  },

  /**
   * Fetch commodity distribution
   * Backend endpoint: GET /api/dashboard/commodity-distribution
   */
  async getCommodityDistribution() {
    return api.get("/dashboard/commodity-distribution");
  },

  /**
   * Fetch stock aging data
   * Backend endpoint: GET /api/dashboard/stock-aging
   */
  async getStockAging() {
    return api.get("/dashboard/stock-aging");
  },

  /**
   * Fetch payment collection data
   * Backend endpoint: GET /api/dashboard/payment-collection
   */
  async getPaymentCollection() {
    return api.get("/dashboard/payment-collection");
  },

  /**
   * Fetch recent activity
   * Backend endpoint: GET /api/dashboard/recent-activity
   */
  async getRecentActivity() {
    return api.get("/dashboard/recent-activity");
  },

  /**
   * Fetch inventory preview
   * Backend endpoint: GET /api/dashboard/inventory-preview
   */
  async getInventoryPreview() {
    return api.get("/dashboard/inventory-preview");
  },

  // ─── PAGE-LEVEL SERVICES ────────────────────────────

  async getFarmers() {
    return entityService.getFarmers();
  },

  async getVendors() {
    return entityService.getVendors();
  },

  async getInventory() {
    return api.get("/inventory");
  },

  async getLoadingEntries() {
    return entityService.getAmadLots();
  },

  async getDispatchEntries() {
    return entityService.getNikasiEntries();
  },

  async getBilling() {
    return entityService.getBilling();
  },

  async getReports(params = {}) {
    return entityService.getReports(params);
  },

  async getSettings() {
    return entityService.getSettings();
  },
};

export default dashboardService;
