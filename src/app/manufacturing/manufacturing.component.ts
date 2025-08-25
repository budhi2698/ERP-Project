import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  currentStock: number;
  minStock: number;
  unitCost: number;
}

interface BillOfMaterials {
  id: string;
  productId: string;
  productName: string;
  materials: MaterialItem[];
  laborHours: number;
  overheadCost: number;
}

interface MaterialItem {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
}

interface WorkOrder {
  id: string;
  orderNumber: string;
  productId: string;
  productName: string;
  quantity: number;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'Pending' | 'In Progress' | 'Quality Check' | 'Completed' | 'On Hold';
  startDate: string;
  dueDate: string;
  completedDate?: string;
  assignedTo: string;
  notes: string;
}

interface ProductionLine {
  id: string;
  name: string;
  status: 'Active' | 'Maintenance' | 'Idle';
  capacity: number;
  efficiency: number;
  currentWorkOrder?: string;
}

interface QualityCheck {
  id: string;
  workOrderId: string;
  inspector: string;
  date: string;
  status: 'Passed' | 'Failed' | 'Pending';
  defects: number;
  notes: string;
}

interface ProductionRecord {
  id: string;
  workOrderId: string;
  productId: string;
  productName: string;
  quantityProduced: number;
  productionLineId: string;
  startTime: string;
  endTime?: string;
  status: 'In Progress' | 'Completed' | 'Paused';
  operatorName: string;
  materialConsumed: { materialId: string; quantity: number; }[];
  notes: string;
  shiftNumber: number;
  qualityPassed: boolean;
}

interface Inventory {
  id: string;
  itemName: string;
  category: 'Raw Material' | 'Work in Progress' | 'Finished Goods';
  quantity: number;
  unit: string;
  location: string;
  lastUpdated: string;
  minLevel: number;
  maxLevel: number;
}

@Component({
  selector: 'app-manufacturing',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './manufacturing.component.html',
  styleUrls: ['./manufacturing.component.scss']
})
export class ManufacturingComponent implements OnInit {

  activeTab: string = 'dashboard';

  // Data arrays
  products: Product[] = [];
  workOrders: WorkOrder[] = [];
  inventory: Inventory[] = [];
  productionLines: ProductionLine[] = [];
  qualityChecks: QualityCheck[] = [];
  billOfMaterials: BillOfMaterials[] = [];
  productionRecords: ProductionRecord[] = [];

  // Form models
  newWorkOrder: Partial<WorkOrder> = {};
  newProduct: Partial<Product> = {};
  newInventoryItem: Partial<Inventory> = {};
  newBOM: Partial<BillOfMaterials> = { materials: [] };
  newProduction: Partial<ProductionRecord> = { materialConsumed: [] };

  // UI state
  showWorkOrderForm: boolean = false;
  showProductForm: boolean = false;
  showInventoryForm: boolean = false;
  showBOMForm: boolean = false;
  showProductionForm: boolean = false;
  editingItemId: string | null = null;
  searchTerm: string = '';
  filterStatus: string = 'all';
  selectedWorkOrderForProduction: WorkOrder | null = null;

  // Dashboard metrics
  metrics = {
    totalOrders: 0,
    completedOrders: 0,
    pendingOrders: 0,
    inProgressOrders: 0,
    totalProduction: 0,
    efficiency: 0,
    defectRate: 0,
    inventoryValue: 0
  };

  constructor() { }

  ngOnInit(): void {
    this.loadDataFromLocalStorage();
    this.initializeSampleData();
    this.calculateMetrics();
  }

  // LocalStorage Management
  loadDataFromLocalStorage(): void {
    const storedProducts = localStorage.getItem('erp_products');
    const storedWorkOrders = localStorage.getItem('erp_workOrders');
    const storedInventory = localStorage.getItem('erp_inventory');
    const storedProductionLines = localStorage.getItem('erp_productionLines');
    const storedQualityChecks = localStorage.getItem('erp_qualityChecks');
    const storedBOM = localStorage.getItem('erp_billOfMaterials');
    const storedProduction = localStorage.getItem('erp_productionRecords');

    if (storedProducts) this.products = JSON.parse(storedProducts);
    if (storedWorkOrders) this.workOrders = JSON.parse(storedWorkOrders);
    if (storedInventory) this.inventory = JSON.parse(storedInventory);
    if (storedProductionLines) this.productionLines = JSON.parse(storedProductionLines);
    if (storedQualityChecks) this.qualityChecks = JSON.parse(storedQualityChecks);
    if (storedBOM) this.billOfMaterials = JSON.parse(storedBOM);
    if (storedProduction) this.productionRecords = JSON.parse(storedProduction);
  }

  saveToLocalStorage(): void {
    localStorage.setItem('erp_products', JSON.stringify(this.products));
    localStorage.setItem('erp_workOrders', JSON.stringify(this.workOrders));
    localStorage.setItem('erp_inventory', JSON.stringify(this.inventory));
    localStorage.setItem('erp_productionLines', JSON.stringify(this.productionLines));
    localStorage.setItem('erp_qualityChecks', JSON.stringify(this.qualityChecks));
    localStorage.setItem('erp_billOfMaterials', JSON.stringify(this.billOfMaterials));
    localStorage.setItem('erp_productionRecords', JSON.stringify(this.productionRecords));
  }

  initializeSampleData(): void {
    if (this.products.length === 0) {
      this.products = [
        { id: '1', name: 'Steel Beam I-200', sku: 'SB-I200', category: 'Structural Steel', unit: 'meters', currentStock: 150, minStock: 50, unitCost: 85 },
        { id: '2', name: 'Steel Plate 10mm', sku: 'SP-10', category: 'Steel Plates', unit: 'sheets', currentStock: 75, minStock: 30, unitCost: 120 },
        { id: '3', name: 'Rebar 16mm', sku: 'RB-16', category: 'Reinforcement', unit: 'tons', currentStock: 45, minStock: 20, unitCost: 650 },
        { id: '4', name: 'Steel Angle 50x50x5', sku: 'SA-505', category: 'Structural Steel', unit: 'meters', currentStock: 200, minStock: 80, unitCost: 42 }
      ];
    }

    if (this.productionLines.length === 0) {
      this.productionLines = [
        { id: '1', name: 'Production Line A - Beams', status: 'Active', capacity: 100, efficiency: 92 },
        { id: '2', name: 'Production Line B - Plates', status: 'Active', capacity: 80, efficiency: 88 },
        { id: '3', name: 'Production Line C - Rebars', status: 'Maintenance', capacity: 120, efficiency: 85 },
        { id: '4', name: 'Production Line D - Angles', status: 'Idle', capacity: 90, efficiency: 90 }
      ];
    }

    if (this.inventory.length === 0) {
      this.inventory = [
        { id: '1', itemName: 'Iron Ore', category: 'Raw Material', quantity: 500, unit: 'tons', location: 'Warehouse A', lastUpdated: new Date().toISOString(), minLevel: 100, maxLevel: 1000 },
        { id: '2', itemName: 'Coal', category: 'Raw Material', quantity: 300, unit: 'tons', location: 'Warehouse A', lastUpdated: new Date().toISOString(), minLevel: 50, maxLevel: 500 },
        { id: '3', itemName: 'Limestone', category: 'Raw Material', quantity: 200, unit: 'tons', location: 'Warehouse B', lastUpdated: new Date().toISOString(), minLevel: 50, maxLevel: 400 },
        { id: '4', itemName: 'Semi-finished Beams', category: 'Work in Progress', quantity: 50, unit: 'pieces', location: 'Production Floor', lastUpdated: new Date().toISOString(), minLevel: 10, maxLevel: 100 }
      ];
    }

    this.saveToLocalStorage();
  }

  // Work Order Management
  createWorkOrder(): void {
    const workOrder: WorkOrder = {
      id: this.generateId(),
      orderNumber: 'WO-' + Date.now().toString().slice(-6),
      productId: this.newWorkOrder.productId || '',
      productName: this.getProductName(this.newWorkOrder.productId || ''),
      quantity: this.newWorkOrder.quantity || 0,
      priority: this.newWorkOrder.priority || 'Medium',
      status: 'Pending',
      startDate: this.newWorkOrder.startDate || new Date().toISOString().split('T')[0],
      dueDate: this.newWorkOrder.dueDate || '',
      assignedTo: this.newWorkOrder.assignedTo || '',
      notes: this.newWorkOrder.notes || ''
    };

    this.workOrders.push(workOrder);
    this.saveToLocalStorage();
    this.resetWorkOrderForm();
    this.calculateMetrics();
  }

  updateWorkOrderStatus(orderId: string, status: WorkOrder['status']): void {
    const order = this.workOrders.find(o => o.id === orderId);
    if (order) {
      order.status = status;
      if (status === 'Completed') {
        order.completedDate = new Date().toISOString().split('T')[0];
      }
      this.saveToLocalStorage();
      this.calculateMetrics();
    }
  }

  deleteWorkOrder(orderId: string): void {
    this.workOrders = this.workOrders.filter(o => o.id !== orderId);
    this.saveToLocalStorage();
    this.calculateMetrics();
  }

  // Product Management
  addProduct(): void {
    const product: Product = {
      id: this.generateId(),
      name: this.newProduct.name || '',
      sku: this.newProduct.sku || '',
      category: this.newProduct.category || '',
      unit: this.newProduct.unit || '',
      currentStock: this.newProduct.currentStock || 0,
      minStock: this.newProduct.minStock || 0,
      unitCost: this.newProduct.unitCost || 0
    };

    this.products.push(product);
    this.saveToLocalStorage();
    this.resetProductForm();
  }

  deleteProduct(productId: string): void {
    this.products = this.products.filter(p => p.id !== productId);
    this.saveToLocalStorage();
  }

  // Inventory Management
  addInventoryItem(): void {
    const item: Inventory = {
      id: this.generateId(),
      itemName: this.newInventoryItem.itemName || '',
      category: this.newInventoryItem.category || 'Raw Material',
      quantity: this.newInventoryItem.quantity || 0,
      unit: this.newInventoryItem.unit || '',
      location: this.newInventoryItem.location || '',
      lastUpdated: new Date().toISOString(),
      minLevel: this.newInventoryItem.minLevel || 0,
      maxLevel: this.newInventoryItem.maxLevel || 0
    };

    this.inventory.push(item);
    this.saveToLocalStorage();
    this.resetInventoryForm();
  }

  updateInventoryQuantity(itemId: string, quantity: number): void {
    const item = this.inventory.find(i => i.id === itemId);
    if (item) {
      item.quantity = quantity;
      item.lastUpdated = new Date().toISOString();
      this.saveToLocalStorage();
    }
  }

  deleteInventoryItem(itemId: string): void {
    this.inventory = this.inventory.filter(i => i.id !== itemId);
    this.saveToLocalStorage();
  }

  // Quality Control
  addQualityCheck(workOrderId: string): void {
    const check: QualityCheck = {
      id: this.generateId(),
      workOrderId: workOrderId,
      inspector: 'QC Inspector',
      date: new Date().toISOString().split('T')[0],
      status: 'Pending',
      defects: 0,
      notes: ''
    };

    this.qualityChecks.push(check);
    this.saveToLocalStorage();
  }

  updateQualityCheck(checkId: string, status: 'Passed' | 'Failed', defects: number, notes: string): void {
    const check = this.qualityChecks.find(q => q.id === checkId);
    if (check) {
      check.status = status;
      check.defects = defects;
      check.notes = notes;
      this.saveToLocalStorage();
    }
  }

  // Production Management
  startProduction(workOrderId: string): void {
    const workOrder = this.workOrders.find(wo => wo.id === workOrderId);
    if (workOrder) {
      this.selectedWorkOrderForProduction = workOrder;
      this.newProduction = {
        workOrderId: workOrderId,
        productId: workOrder.productId,
        productName: workOrder.productName,
        productionLineId: '',
        quantityProduced: 0,
        operatorName: '',
        shiftNumber: 1,
        materialConsumed: [],
        notes: ''
      };
      this.showProductionForm = true;
    }
  }

  recordProduction(): void {
    const production: ProductionRecord = {
      id: this.generateId(),
      workOrderId: this.newProduction.workOrderId || '',
      productId: this.newProduction.productId || '',
      productName: this.newProduction.productName || '',
      quantityProduced: this.newProduction.quantityProduced || 0,
      productionLineId: this.newProduction.productionLineId || '',
      startTime: new Date().toISOString(),
      status: 'In Progress',
      operatorName: this.newProduction.operatorName || '',
      materialConsumed: this.newProduction.materialConsumed || [],
      notes: this.newProduction.notes || '',
      shiftNumber: this.newProduction.shiftNumber || 1,
      qualityPassed: false
    };

    // Add production record
    this.productionRecords.push(production);

    // Update work order status
    const workOrder = this.workOrders.find(wo => wo.id === production.workOrderId);
    if (workOrder) {
      workOrder.status = 'In Progress';
    }

    // Update production line status
    const line = this.productionLines.find(pl => pl.id === production.productionLineId);
    if (line) {
      line.currentWorkOrder = production.workOrderId;
      line.status = 'Active';
    }

    // Deduct raw materials from inventory
    production.materialConsumed.forEach(material => {
      const inventoryItem = this.inventory.find(item => item.id === material.materialId);
      if (inventoryItem) {
        inventoryItem.quantity -= material.quantity;
        inventoryItem.lastUpdated = new Date().toISOString();
      }
    });

    this.saveToLocalStorage();
    this.resetProductionForm();
    this.calculateMetrics();
  }

  completeProduction(productionId: string): void {
    const production = this.productionRecords.find(pr => pr.id === productionId);
    if (production) {
      production.status = 'Completed';
      production.endTime = new Date().toISOString();

      // Update product stock
      const product = this.products.find(p => p.id === production.productId);
      if (product) {
        product.currentStock += production.quantityProduced;
      }

      // Update work order
      const workOrder = this.workOrders.find(wo => wo.id === production.workOrderId);
      if (workOrder) {
        const totalProduced = this.productionRecords
          .filter(pr => pr.workOrderId === workOrder.id && pr.status === 'Completed')
          .reduce((sum, pr) => sum + pr.quantityProduced, 0);

        if (totalProduced >= workOrder.quantity) {
          workOrder.status = 'Completed';
          workOrder.completedDate = new Date().toISOString().split('T')[0];
        }
      }

      // Free up production line
      const line = this.productionLines.find(pl => pl.id === production.productionLineId);
      if (line) {
        line.currentWorkOrder = undefined;
        line.status = 'Idle';
      }

      this.saveToLocalStorage();
      this.calculateMetrics();
    }
  }

  addMaterialToProduction(): void {
    if (!this.newProduction.materialConsumed) {
      this.newProduction.materialConsumed = [];
    }
    this.newProduction.materialConsumed.push({ materialId: '', quantity: 0 });
  }

  removeMaterialFromProduction(index: number): void {
    if (this.newProduction.materialConsumed) {
      this.newProduction.materialConsumed.splice(index, 1);
    }
  }

  getActiveProductions(): ProductionRecord[] {
    return this.productionRecords.filter(pr => pr.status === 'In Progress');
  }

  getProductionByWorkOrder(workOrderId: string): ProductionRecord[] {
    return this.productionRecords.filter(pr => pr.workOrderId === workOrderId);
  }

  // Metrics Calculation
  calculateMetrics(): void {
    this.metrics.totalOrders = this.workOrders.length;
    this.metrics.completedOrders = this.workOrders.filter(o => o.status === 'Completed').length;
    this.metrics.pendingOrders = this.workOrders.filter(o => o.status === 'Pending').length;
    this.metrics.inProgressOrders = this.workOrders.filter(o => o.status === 'In Progress').length;

    this.metrics.totalProduction = this.workOrders
      .filter(o => o.status === 'Completed')
      .reduce((sum, o) => sum + o.quantity, 0);

    const activeLines = this.productionLines.filter(l => l.status === 'Active');
    this.metrics.efficiency = activeLines.length > 0
      ? activeLines.reduce((sum, l) => sum + l.efficiency, 0) / activeLines.length
      : 0;

    const totalChecks = this.qualityChecks.length;
    const failedChecks = this.qualityChecks.filter(q => q.status === 'Failed').length;
    this.metrics.defectRate = totalChecks > 0 ? (failedChecks / totalChecks) * 100 : 0;

    this.metrics.inventoryValue = this.products.reduce((sum, p) => sum + (p.currentStock * p.unitCost), 0);
  }

  // Helper Functions
  generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  getProductName(productId: string): string {
    const product = this.products.find(p => p.id === productId);
    return product ? product.name : '';
  }

  getProductionLineName(lineId: string): string {
    const line = this.productionLines.find(l => l.id === lineId);
    return line ? line.name : 'Line ' + lineId;
  }

  calculateDuration(startTime: string, endTime?: string): string {
    if (!endTime) return '-';
    const duration = (new Date(endTime).getTime() - new Date(startTime).getTime()) / 3600000;
    return duration.toFixed(1) + ' hrs';
  }

  getFilteredWorkOrders(): WorkOrder[] {
    let filtered = this.workOrders;

    if (this.filterStatus !== 'all') {
      filtered = filtered.filter(o => o.status === this.filterStatus);
    }

    if (this.searchTerm) {
      filtered = filtered.filter(o =>
        o.orderNumber.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        o.productName.toLowerCase().includes(this.searchTerm.toLowerCase())
      );
    }

    return filtered;
  }

  getLowStockItems(): Product[] {
    return this.products.filter(p => p.currentStock <= p.minStock);
  }

  getStatusColor(status: string): string {
    const colors: { [key: string]: string } = {
      'Pending': 'badge-warning',
      'In Progress': 'badge-info',
      'Quality Check': 'badge-purple',
      'Completed': 'badge-success',
      'On Hold': 'badge-danger',
      'Active': 'badge-success',
      'Maintenance': 'badge-warning',
      'Idle': 'badge-secondary',
      'Passed': 'badge-success',
      'Failed': 'badge-danger'
    };
    return colors[status] || 'badge-secondary';
  }

  getPriorityColor(priority: string): string {
    const colors: { [key: string]: string } = {
      'Low': 'text-secondary',
      'Medium': 'text-info',
      'High': 'text-warning',
      'Urgent': 'text-danger'
    };
    return colors[priority] || 'text-secondary';
  }

  // Form Reset Functions
  resetWorkOrderForm(): void {
    this.newWorkOrder = {};
    this.showWorkOrderForm = false;
  }

  resetProductForm(): void {
    this.newProduct = {};
    this.showProductForm = false;
  }

  resetInventoryForm(): void {
    this.newInventoryItem = {};
    this.showInventoryForm = false;
  }

  resetBOMForm(): void {
    this.newBOM = { materials: [] };
    this.showBOMForm = false;
  }

  resetProductionForm(): void {
    this.newProduction = { materialConsumed: [] };
    this.showProductionForm = false;
    this.selectedWorkOrderForProduction = null;
  }

  // Tab Navigation
  setActiveTab(tab: string): void {
    this.activeTab = tab;
  }

  getPendingWorkOrders(): WorkOrder[] {
  return this.workOrders.filter(o => o.status === 'Pending');
}


}
