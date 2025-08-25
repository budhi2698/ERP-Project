import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface Asset {
  id: string;
  code: string;
  name: string;
  category: string;
  department: string;
  location: string;
  purchaseDate: string;
  purchaseValue: number;
  depreciationRate: number;
  manufacturer: string;
  model: string;
  serialNumber: string;
  warrantyExpiry: string;
  status: string;
  assignedTo: string;
  nextService: string;
  notes: string;
  maintenanceHistory: MaintenanceRecord[];
}

interface MaintenanceRecord {
  id: string;
  date: string;
  type: string;
  description: string;
  cost: number;
  technician: string;
  downtime: number;
}

@Component({
  selector: 'app-asset-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Header -->
    <header class="header">
      <div class="header-content">
        <div class="logo-section">
          <div>
            <h1>Asset Management System</h1>
            <div class="org-name">NGN Technologies</div>
          </div>
        </div>
        <div class="user-info">
          <span>User: Karma Dorji</span>
          <span>Department: Finance</span>
          <span>{{ currentDate | date:'MMM d, yyyy' }}</span>
        </div>
      </div>
    </header>

    <!-- Navigation -->
    <nav class="nav">
      <div class="nav-content">
        <a class="nav-item" [class.active]="activeTab === 'assets'" (click)="setActiveTab('assets')">Assets</a>
        <a class="nav-item" [class.active]="activeTab === 'maintenance'" (click)="setActiveTab('maintenance')">Maintenance</a>
        <a class="nav-item" [class.active]="activeTab === 'reports'" (click)="setActiveTab('reports')">Reports</a>
        <a class="nav-item" (click)="setActiveTab('categories')">Categories</a>
        <a class="nav-item" (click)="setActiveTab('locations')">Locations</a>
        <a class="nav-item" (click)="setActiveTab('settings')">Settings</a>
      </div>
    </nav>

    <!-- Main Container -->
    <div class="container">
      <!-- Assets Tab -->
      <div *ngIf="activeTab === 'assets'">
        <!-- Statistics -->
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Total Assets</div>
            <div class="stat-value">{{ totalAssets }}</div>
            <div class="stat-change">Active: {{ activeCount }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Total Value</div>
            <div class="stat-value">Nu. {{ totalValue | number:'1.0-0' }}</div>
            <div class="stat-change">Depreciated: Nu. {{ depreciatedValue | number:'1.0-0' }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Under Maintenance</div>
            <div class="stat-value">{{ maintenanceCount }}</div>
            <div class="stat-change">This month: {{ monthlyMaintenance }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Due for Service</div>
            <div class="stat-value">{{ dueService }}</div>
            <div class="stat-change">Overdue: {{ overdueService }}</div>
          </div>
        </div>

        <!-- Toolbar -->
        <div class="toolbar">
          <div class="search-box">
            <input type="text" [(ngModel)]="searchTerm" (input)="filterAssets()" placeholder="Search by code, name, location...">
            <select [(ngModel)]="categoryFilter" (change)="filterAssets()">
              <option value="">All Categories</option>
              <option value="Vehicles">Vehicles</option>
              <option value="IT Equipment">IT Equipment</option>
              <option value="Office Equipment">Office Equipment</option>
              <option value="Machinery">Machinery</option>
              <option value="Furniture">Furniture</option>
            </select>
            <select [(ngModel)]="statusFilter" (change)="filterAssets()">
              <option value="">All Status</option>
              <option value="Active">Active</option>
              <option value="Under Maintenance">Under Maintenance</option>
              <option value="Retired">Retired</option>
              <option value="Disposed">Disposed</option>
            </select>
          </div>
          <div class="btn-group">
            <button class="btn btn-primary" (click)="openAddModal()">+ Add Asset</button>
            <button class="btn" (click)="exportData()">Export</button>
            <button class="btn" (click)="printAssets()">Print</button>
          </div>
        </div>

        <!-- Table -->
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th (click)="sortBy('code')">Asset Code ↕</th>
                <th (click)="sortBy('name')">Name ↕</th>
                <th>Category</th>
                <th>Department</th>
                <th>Location</th>
                <th>Purchase Date</th>
                <th>Purchase Value</th>
                <th>Current Value</th>
                <th>Status</th>
                <th>Assigned To</th>
                <th>Next Service</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let asset of paginatedAssets">
                <td><span class="asset-code">{{ asset.code }}</span></td>
                <td>{{ asset.name }}</td>
                <td>{{ asset.category }}</td>
                <td>{{ asset.department }}</td>
                <td>{{ asset.location }}</td>
                <td>{{ asset.purchaseDate | date:'dd/MM/yyyy' }}</td>
                <td>Nu. {{ asset.purchaseValue | number:'1.0-0' }}</td>
                <td>Nu. {{ calculateCurrentValue(asset) | number:'1.0-0' }}</td>
                <td><span class="status" [ngClass]="getStatusClass(asset.status)">{{ asset.status }}</span></td>
                <td>{{ asset.assignedTo }}</td>
                <td>{{ asset.nextService | date:'dd/MM/yyyy' }}</td>
                <td>
                  <div class="actions">
                    <button class="action-btn edit" (click)="editAsset(asset)">Edit</button>
                    <button class="action-btn delete" (click)="deleteAsset(asset.id)">Delete</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="pagination">
            <div class="pagination-info">
              Showing {{ paginationStart }} to {{ paginationEnd }} of {{ filteredAssets.length }} entries
            </div>
            <div class="pagination-controls">
              <button class="page-btn" (click)="previousPage()" [disabled]="currentPage === 1">Previous</button>
              <button class="page-btn active">{{ currentPage }}</button>
              <button class="page-btn" (click)="nextPage()" [disabled]="currentPage >= totalPages">Next</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Maintenance Tab -->
      <div *ngIf="activeTab === 'maintenance'">
        <div class="maintenance-section">
          <h2>Maintenance Schedule</h2>
          <div class="toolbar">
            <div class="search-box">
              <select [(ngModel)]="maintenanceFilter" (change)="filterMaintenance()">
                <option value="all">All Assets</option>
                <option value="due">Due This Month</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
            <button class="btn btn-primary" (click)="openMaintenanceModal()">+ Log Maintenance</button>
          </div>

          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th>Asset Code</th>
                  <th>Asset Name</th>
                  <th>Last Maintenance</th>
                  <th>Next Service</th>
                  <th>Status</th>
                  <th>Days Until Service</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let asset of maintenanceAssets">
                  <td><span class="asset-code">{{ asset.code }}</span></td>
                  <td>{{ asset.name }}</td>
                  <td>{{ getLastMaintenance(asset) | date:'dd/MM/yyyy' }}</td>
                  <td>{{ asset.nextService | date:'dd/MM/yyyy' }}</td>
                  <td>
                    <span class="status" [ngClass]="getMaintenanceStatusClass(asset)">
                      {{ getMaintenanceStatus(asset) }}
                    </span>
                  </td>
                  <td>{{ getDaysUntilService(asset) }}</td>
                  <td>
                    <button class="action-btn" (click)="logMaintenanceForAsset(asset)">Log Service</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Reports Tab -->
      <div *ngIf="activeTab === 'reports'" class="reports-section">
        <h2>Asset Reports</h2>

        <div class="report-options">
          <div class="report-card" (click)="generateReport('summary')">
            <h3>Summary Report</h3>
            <p>Overview of all assets, values, and statistics</p>
          </div>
          <div class="report-card" (click)="generateReport('depreciation')">
            <h3>Depreciation Report</h3>
            <p>Asset depreciation analysis and current values</p>
          </div>
          <div class="report-card" (click)="generateReport('maintenance')">
            <h3>Maintenance Report</h3>
            <p>Maintenance history and upcoming schedule</p>
          </div>
          <div class="report-card" (click)="generateReport('department')">
            <h3>Department-wise Report</h3>
            <p>Assets grouped by departments</p>
          </div>
          <div class="report-card" (click)="generateReport('location')">
            <h3>Location-wise Report</h3>
            <p>Assets grouped by locations</p>
          </div>
          <div class="report-card" (click)="generateReport('category')">
            <h3>Category Report</h3>
            <p>Assets grouped by categories</p>
          </div>
        </div>

        <!-- Report Display Area -->
        <div *ngIf="currentReport" class="report-display">
          <div class="report-header">
            <h3>{{ currentReport.title }}</h3>
            <div class="report-actions">
              <button class="btn" (click)="printReport()">Print Report</button>
              <button class="btn" (click)="exportReport()">Export PDF</button>
              <button class="btn" (click)="closeReport()">Close</button>
            </div>
          </div>
          <div class="report-content" [innerHTML]="currentReport.content"></div>
        </div>
      </div>
    </div>

    <!-- Add/Edit Asset Modal -->
    <div class="modal" [class.active]="showAssetModal">
      <div class="modal-content">
        <div class="modal-header">
          <h2>{{ editingAsset ? 'Edit Asset' : 'Add New Asset' }}</h2>
          <button class="modal-close" (click)="closeAssetModal()">&times;</button>
        </div>
        <div class="modal-body">
          <form #assetForm="ngForm">
            <div class="form-grid">
              <div class="form-group">
                <label>Asset Code <span class="required">*</span></label>
                <input type="text" [(ngModel)]="currentAsset.code" name="code" required placeholder="BT-XXX-0000">
              </div>
              <div class="form-group">
                <label>Asset Name <span class="required">*</span></label>
                <input type="text" [(ngModel)]="currentAsset.name" name="name" required>
              </div>
              <div class="form-group">
                <label>Category <span class="required">*</span></label>
                <select [(ngModel)]="currentAsset.category" name="category" required>
                  <option value="">Select Category</option>
                  <option value="Vehicles">Vehicles</option>
                  <option value="IT Equipment">IT Equipment</option>
                  <option value="Office Equipment">Office Equipment</option>
                  <option value="Machinery">Machinery</option>
                  <option value="Furniture">Furniture</option>
                </select>
              </div>
              <div class="form-group">
                <label>Department <span class="required">*</span></label>
                <select [(ngModel)]="currentAsset.department" name="department" required>
                  <option value="">Select Department</option>
                  <option value="Finance">Finance</option>
                  <option value="Administration">Administration</option>
                  <option value="IT">IT</option>
                  <option value="HR">Human Resources</option>
                  <option value="Operations">Operations</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
              <div class="form-group">
                <label>Location <span class="required">*</span></label>
                <select [(ngModel)]="currentAsset.location" name="location" required>
                  <option value="">Select Location</option>
                  <option value="Thimphu HQ">Thimphu HQ</option>
                  <option value="Paro Office">Paro Office</option>
                  <option value="Punakha Branch">Punakha Branch</option>
                  <option value="Phuentsholing Office">Phuentsholing Office</option>
                  <option value="Bumthang Office">Bumthang Office</option>
                  <option value="Mongar Office">Mongar Office</option>
                  <option value="Trashigang Office">Trashigang Office</option>
                </select>
              </div>
              <div class="form-group">
                <label>Purchase Date <span class="required">*</span></label>
                <input type="date" [(ngModel)]="currentAsset.purchaseDate" name="purchaseDate" required>
              </div>
              <div class="form-group">
                <label>Purchase Value (Nu.) <span class="required">*</span></label>
                <input type="number" [(ngModel)]="currentAsset.purchaseValue" name="purchaseValue" required min="0">
              </div>
              <div class="form-group">
                <label>Depreciation Rate (% per year)</label>
                <input type="number" [(ngModel)]="currentAsset.depreciationRate" name="depreciationRate" min="0" max="100">
              </div>
              <div class="form-group">
                <label>Manufacturer</label>
                <input type="text" [(ngModel)]="currentAsset.manufacturer" name="manufacturer">
              </div>
              <div class="form-group">
                <label>Model</label>
                <input type="text" [(ngModel)]="currentAsset.model" name="model">
              </div>
              <div class="form-group">
                <label>Serial Number</label>
                <input type="text" [(ngModel)]="currentAsset.serialNumber" name="serialNumber">
              </div>
              <div class="form-group">
                <label>Warranty Expiry</label>
                <input type="date" [(ngModel)]="currentAsset.warrantyExpiry" name="warrantyExpiry">
              </div>
              <div class="form-group">
                <label>Status</label>
                <select [(ngModel)]="currentAsset.status" name="status">
                  <option value="Active">Active</option>
                  <option value="Under Maintenance">Under Maintenance</option>
                  <option value="Retired">Retired</option>
                  <option value="Disposed">Disposed</option>
                </select>
              </div>
              <div class="form-group">
                <label>Assigned To</label>
                <input type="text" [(ngModel)]="currentAsset.assignedTo" name="assignedTo" placeholder="Employee name or ID">
              </div>
              <div class="form-group full-width">
                <label>Notes</label>
                <textarea [(ngModel)]="currentAsset.notes" name="notes" placeholder="Additional information..."></textarea>
              </div>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn" (click)="closeAssetModal()">Cancel</button>
          <button class="btn btn-primary" (click)="saveAsset()" [disabled]="!assetForm.valid">Save Asset</button>
        </div>
      </div>
    </div>

    <!-- Maintenance Modal -->
    <div class="modal" [class.active]="showMaintenanceModal">
      <div class="modal-content modal-small">
        <div class="modal-header">
          <h2>Log Maintenance</h2>
          <button class="modal-close" (click)="closeMaintenanceModal()">&times;</button>
        </div>
        <div class="modal-body">
          <form #maintenanceForm="ngForm">
            <div class="form-group">
              <label>Asset <span class="required">*</span></label>
              <select [(ngModel)]="currentMaintenance.assetId" name="assetId" required>
                <option value="">Select Asset</option>
                <option *ngFor="let asset of assets" [value]="asset.id">
                  {{ asset.code }} - {{ asset.name }}
                </option>
              </select>
            </div>
            <div class="form-group">
              <label>Maintenance Type <span class="required">*</span></label>
              <select [(ngModel)]="currentMaintenance.type" name="type" required>
                <option value="">Select Type</option>
                <option value="Preventive">Preventive</option>
                <option value="Corrective">Corrective</option>
                <option value="Emergency">Emergency</option>
                <option value="Inspection">Inspection</option>
              </select>
            </div>
            <div class="form-group">
              <label>Date <span class="required">*</span></label>
              <input type="date" [(ngModel)]="currentMaintenance.date" name="date" required>
            </div>
            <div class="form-group">
              <label>Technician <span class="required">*</span></label>
              <input type="text" [(ngModel)]="currentMaintenance.technician" name="technician" required>
            </div>
            <div class="form-group">
              <label>Cost (Nu.)</label>
              <input type="number" [(ngModel)]="currentMaintenance.cost" name="cost" min="0">
            </div>
            <div class="form-group">
              <label>Downtime (hours)</label>
              <input type="number" [(ngModel)]="currentMaintenance.downtime" name="downtime" min="0">
            </div>
            <div class="form-group full-width">
              <label>Description <span class="required">*</span></label>
              <textarea [(ngModel)]="currentMaintenance.description" name="description" required></textarea>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn" (click)="closeMaintenanceModal()">Cancel</button>
          <button class="btn btn-primary" (click)="saveMaintenance()" [disabled]="!maintenanceForm.valid">Save</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    :host {
      display: block;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background: #f5f5f5;
      color: #333;
      line-height: 1.6;
      min-height: 100vh;
    }

    /* Header */
    .header {
      background: #2c3e50;
      color: white;
      padding: 15px 20px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }

    .header-content {
      max-width: 1400px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .logo-section h1 {
      font-size: 22px;
      font-weight: 500;
    }

    .org-name {
      font-size: 12px;
      opacity: 0.9;
      margin-top: 2px;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 20px;
      font-size: 14px;
    }

    /* Navigation */
    .nav {
      background: #34495e;
      padding: 0 20px;
    }

    .nav-content {
      max-width: 1400px;
      margin: 0 auto;
      display: flex;
      gap: 0;
    }

    .nav-item {
      padding: 12px 20px;
      color: white;
      text-decoration: none;
      font-size: 14px;
      border-bottom: 3px solid transparent;
      transition: all 0.2s;
      cursor: pointer;
    }

    .nav-item:hover {
      background: #2c3e50;
    }

    .nav-item.active {
      background: #2c3e50;
      border-bottom-color: #3498db;
    }

    /* Container */
    .container {
      max-width: 1400px;
      margin: 20px auto;
      padding: 0 20px;
    }

    /* Stats */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 15px;
      margin-bottom: 25px;
    }

    .stat-card {
      background: white;
      padding: 15px;
      border: 1px solid #ddd;
      border-radius: 4px;
    }

    .stat-label {
      font-size: 12px;
      color: #666;
      margin-bottom: 5px;
      text-transform: uppercase;
    }

    .stat-value {
      font-size: 24px;
      font-weight: 600;
      color: #2c3e50;
    }

    .stat-change {
      font-size: 11px;
      margin-top: 5px;
      color: #666;
    }

    /* Toolbar */
    .toolbar {
      background: white;
      padding: 15px;
      margin-bottom: 20px;
      border: 1px solid #ddd;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }

    .search-box {
      display: flex;
      gap: 10px;
      flex: 1;
      max-width: 600px;
    }

    .search-box input,
    .search-box select {
      padding: 8px 12px;
      border: 1px solid #ccc;
      border-radius: 3px;
      font-size: 14px;
    }

    .search-box input {
      flex: 1;
    }

    .btn-group {
      display: flex;
      gap: 10px;
    }

    .btn {
      padding: 8px 16px;
      border: 1px solid #ddd;
      background: white;
      cursor: pointer;
      font-size: 14px;
      border-radius: 3px;
      transition: all 0.2s;
    }

    .btn:hover:not(:disabled) {
      background: #f8f8f8;
    }

    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-primary {
      background: #3498db;
      color: white;
      border-color: #3498db;
    }

    .btn-primary:hover:not(:disabled) {
      background: #2980b9;
    }

    /* Table */
    .table-container {
      background: white;
      border: 1px solid #ddd;
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th {
      background: #f8f8f8;
      padding: 10px;
      text-align: left;
      font-size: 13px;
      font-weight: 600;
      color: #555;
      border-bottom: 2px solid #ddd;
      white-space: nowrap;
      cursor: pointer;
      user-select: none;
    }

    td {
      padding: 10px;
      font-size: 13px;
      border-bottom: 1px solid #eee;
    }

    tr:hover {
      background: #f9f9f9;
    }

    .asset-code {
      font-family: 'Courier New', monospace;
      font-weight: 600;
      color: #2c3e50;
    }

    .status {
      padding: 3px 8px;
      border-radius: 3px;
      font-size: 11px;
      font-weight: 600;
      display: inline-block;
    }

    .status.active {
      background: #d4edda;
      color: #155724;
    }

    .status.maintenance {
      background: #fff3cd;
      color: #856404;
    }

    .status.retired {
      background: #f8d7da;
      color: #721c24;
    }

    .status.disposed {
      background: #e2e3e5;
      color: #383d41;
    }

    .status.overdue {
      background: #f8d7da;
      color: #721c24;
    }

    .status.due-soon {
      background: #fff3cd;
      color: #856404;
    }

    .status.on-schedule {
      background: #d4edda;
      color: #155724;
    }

    .actions {
      display: flex;
      gap: 5px;
    }

    .action-btn {
      padding: 4px 8px;
      font-size: 12px;
      border: 1px solid #ddd;
      background: white;
      cursor: pointer;
      border-radius: 2px;
    }

    .action-btn:hover {
      background: #f0f0f0;
    }

    .action-btn.edit {
      color: #3498db;
    }

    .action-btn.delete {
      color: #e74c3c;
    }

    /* Pagination */
    .pagination {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 15px;
      background: #f8f8f8;
      border-top: 1px solid #ddd;
    }

    .pagination-info {
      font-size: 13px;
      color: #666;
    }

    .pagination-controls {
      display: flex;
      gap: 5px;
    }

    .page-btn {
      padding: 5px 10px;
      border: 1px solid #ddd;
      background: white;
      cursor: pointer;
      font-size: 13px;
    }

    .page-btn:hover:not(:disabled) {
      background: #f0f0f0;
    }

    .page-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .page-btn.active {
      background: #3498db;
      color: white;
      border-color: #3498db;
    }

    /* Modal */
    .modal {
      display: none;
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0,0,0,0.5);
      z-index: 1000;
      align-items: center;
      justify-content: center;
    }

    .modal.active {
      display: flex;
    }

    .modal-content {
      background: white;
      width: 90%;
      max-width: 800px;
      max-height: 90vh;
      overflow-y: auto;
      border-radius: 4px;
    }

    .modal-content.modal-small {
      max-width: 500px;
    }

    .modal-header {
      padding: 15px 20px;
      background: #f8f8f8;
      border-bottom: 1px solid #ddd;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .modal-header h2 {
      font-size: 18px;
      font-weight: 500;
    }

    .modal-close {
      font-size: 24px;
      cursor: pointer;
      color: #999;
      border: none;
      background: none;
    }

    .modal-body {
      padding: 20px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 15px;
    }

    .form-group {
      display: flex;
      flex-direction: column;
    }

    .form-group.full-width {
      grid-column: 1 / -1;
    }

    .form-group label {
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 5px;
      color: #555;
    }

    .form-group label .required {
      color: #e74c3c;
    }

    .form-group input,
    .form-group select,
    .form-group textarea {
      padding: 8px;
      border: 1px solid #ccc;
      border-radius: 3px;
      font-size: 14px;
      font-family: inherit;
    }

    .form-group textarea {
      resize: vertical;
      min-height: 80px;
    }

    .form-group input:focus,
    .form-group select:focus,
    .form-group textarea:focus {
      outline: none;
      border-color: #3498db;
    }

    .modal-footer {
      padding: 15px 20px;
      background: #f8f8f8;
      border-top: 1px solid #ddd;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    /* Maintenance Section */
    .maintenance-section {
      background: white;
      padding: 20px;
      border-radius: 4px;
    }

    .maintenance-section h2 {
      margin-bottom: 20px;
      color: #2c3e50;
    }

    /* Reports Section */
    .reports-section {
      background: white;
      padding: 20px;
      border-radius: 4px;
    }

    .reports-section h2 {
      margin-bottom: 20px;
      color: #2c3e50;
    }

    .report-options {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }

    .report-card {
      background: #f8f9fa;
      padding: 20px;
      border-radius: 4px;
      border: 1px solid #ddd;
      cursor: pointer;
      transition: all 0.3s;
    }

    .report-card:hover {
      background: white;
      box-shadow: 0 4px 8px rgba(0,0,0,0.1);
      transform: translateY(-2px);
    }

    .report-card h3 {
      color: #2c3e50;
      margin-bottom: 10px;
      font-size: 16px;
    }

    .report-card p {
      color: #666;
      font-size: 13px;
    }

    .report-display {
      background: white;
      border: 1px solid #ddd;
      border-radius: 4px;
      margin-top: 20px;
    }

    .report-header {
      padding: 15px 20px;
      background: #f8f8f8;
      border-bottom: 1px solid #ddd;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .report-header h3 {
      color: #2c3e50;
      margin: 0;
    }

    .report-actions {
      display: flex;
      gap: 10px;
    }

    .report-content {
      padding: 20px;
      max-height: 600px;
      overflow-y: auto;
    }

    .report-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 20px;
    }

    .report-table th,
    .report-table td {
      padding: 8px;
      text-align: left;
      border: 1px solid #ddd;
    }

    .report-table th {
      background: #f8f8f8;
      font-weight: 600;
    }

    .report-summary {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 4px;
      margin-bottom: 20px;
    }

    .report-summary h4 {
      color: #2c3e50;
      margin-bottom: 10px;
    }

    .report-summary-item {
      display: flex;
      justify-content: space-between;
      padding: 5px 0;
      border-bottom: 1px solid #e0e0e0;
    }

    .report-summary-item:last-child {
      border-bottom: none;
    }

    /* Print Styles */
    @media print {
      .header, .nav, .toolbar, .btn-group, .actions, .modal-close, .report-actions {
        display: none !important;
      }

      .container {
        padding: 0;
      }

      .table-container {
        border: none;
      }

      .report-content {
        max-height: none;
      }
    }

    /* Responsive */
    @media (max-width: 768px) {
      .header-content {
        flex-direction: column;
        gap: 10px;
      }

      .nav-content {
        overflow-x: auto;
      }

      .stats-grid {
        grid-template-columns: 1fr 1fr;
      }

      .toolbar {
        flex-direction: column;
      }

      .search-box {
        max-width: 100%;
        width: 100%;
      }

      .form-grid {
        grid-template-columns: 1fr;
      }

      .report-options {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class AssetManagementComponent implements OnInit {
  // Data
  assets: Asset[] = [];
  filteredAssets: Asset[] = [];
  paginatedAssets: Asset[] = [];
  maintenanceAssets: Asset[] = [];

  // UI State
  activeTab: string = 'assets';
  showAssetModal: boolean = false;
  showMaintenanceModal: boolean = false;
  editingAsset: boolean = false;
  currentReport: any = null;

  // Current Models
  currentAsset: Asset = this.getEmptyAsset();
  currentMaintenance: any = {
    assetId: '',
    type: '',
    date: '',
    technician: '',
    cost: 0,
    downtime: 0,
    description: ''
  };

  // Filters
  searchTerm: string = '';
  categoryFilter: string = '';
  statusFilter: string = '';
  maintenanceFilter: string = 'all';
  sortField: string = '';
  sortDirection: string = 'asc';

  // Pagination
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 1;
  paginationStart: number = 0;
  paginationEnd: number = 0;

  // Statistics
  totalAssets: number = 0;
  activeCount: number = 0;
  totalValue: number = 0;
  depreciatedValue: number = 0;
  maintenanceCount: number = 0;
  monthlyMaintenance: number = 0;
  dueService: number = 0;
  overdueService: number = 0;

  // Other
  currentDate: Date = new Date();

  ngOnInit(): void {
    this.loadAssets();
    this.updateStatistics();
    this.filterAssets();
  }

  // Data Management
  loadAssets(): void {
    const stored = localStorage.getItem('bhutanAssets');
    if (stored) {
      this.assets = JSON.parse(stored);
    } else {
      this.assets = this.generateBhutaneseAssets();
      this.saveAssets();
    }
  }

  saveAssets(): void {
    localStorage.setItem('bhutanAssets', JSON.stringify(this.assets));
  }

  generateBhutaneseAssets(): Asset[] {
    return [
      {
        id: this.generateId(),
        code: 'BT-VEH-0001',
        name: 'Toyota Hilux Double Cab',
        category: 'Vehicles',
        department: 'Administration',
        location: 'Thimphu HQ',
        purchaseDate: '2022-03-15',
        purchaseValue: 1850000,
        depreciationRate: 15,
        manufacturer: 'Toyota',
        model: 'Hilux 2.8L',
        serialNumber: 'TOY2022HLX001',
        warrantyExpiry: '2025-03-15',
        status: 'Active',
        assignedTo: 'Tshering Dorji',
        nextService: '2025-03-15',
        notes: 'Official vehicle for field visits',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-ITE-0045',
        name: 'Dell OptiPlex Desktop',
        category: 'IT Equipment',
        department: 'Finance',
        location: 'Thimphu HQ',
        purchaseDate: '2023-01-10',
        purchaseValue: 65000,
        depreciationRate: 20,
        manufacturer: 'Dell',
        model: 'OptiPlex 7090',
        serialNumber: 'DELL2023OPT045',
        warrantyExpiry: '2026-01-10',
        status: 'Active',
        assignedTo: 'Karma Wangchuk',
        nextService: '2025-07-10',
        notes: 'Finance department workstation',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-MAC-0012',
        name: 'Komatsu Excavator PC200',
        category: 'Machinery',
        department: 'Operations',
        location: 'Phuentsholing Office',
        purchaseDate: '2021-06-20',
        purchaseValue: 4500000,
        depreciationRate: 12,
        manufacturer: 'Komatsu',
        model: 'PC200-8',
        serialNumber: 'KOM2021PC012',
        warrantyExpiry: '2025-06-20',
        status: 'Under Maintenance',
        assignedTo: 'Operations Team',
        nextService: '2025-02-20',
        notes: 'Primary excavator for construction projects',
        maintenanceHistory: [
          {
            id: this.generateId(),
            date: '2025-01-15',
            type: 'Preventive',
            description: 'Regular 500-hour service',
            cost: 25000,
            technician: 'Dorji Wangmo',
            downtime: 8
          }
        ]
      },
      {
        id: this.generateId(),
        code: 'BT-OFE-0089',
        name: 'Canon Photocopier',
        category: 'Office Equipment',
        department: 'Administration',
        location: 'Thimphu HQ',
        purchaseDate: '2022-09-05',
        purchaseValue: 185000,
        depreciationRate: 15,
        manufacturer: 'Canon',
        model: 'imageRUNNER 2625i',
        serialNumber: 'CAN2022IRC089',
        warrantyExpiry: '2025-09-05',
        status: 'Active',
        assignedTo: 'Admin Office',
        nextService: '2025-03-05',
        notes: 'Main office photocopier',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-FUR-0234',
        name: 'Executive Desk Set',
        category: 'Furniture',
        department: 'Administration',
        location: 'Thimphu HQ',
        purchaseDate: '2023-02-15',
        purchaseValue: 45000,
        depreciationRate: 10,
        manufacturer: 'Bhutan Furniture',
        model: 'Executive Series',
        serialNumber: 'BFE2023234',
        warrantyExpiry: '2025-02-15',
        status: 'Active',
        assignedTo: 'Director Office',
        nextService: '2025-02-15',
        notes: 'Director office furniture',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-VEH-0002',
        name: 'Maruti Suzuki Swift Dzire',
        category: 'Vehicles',
        department: 'Finance',
        location: 'Paro Office',
        purchaseDate: '2021-11-10',
        purchaseValue: 685000,
        depreciationRate: 15,
        manufacturer: 'Maruti Suzuki',
        model: 'Swift Dzire VXI',
        serialNumber: 'MAR2021SDZ002',
        warrantyExpiry: '2025-11-10',
        status: 'Active',
        assignedTo: 'Finance Team',
        nextService: '2025-05-10',
        notes: 'Pool vehicle for office use',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-ITE-0078',
        name: 'HP LaserJet Printer',
        category: 'IT Equipment',
        department: 'HR',
        location: 'Thimphu HQ',
        purchaseDate: '2023-04-20',
        purchaseValue: 35000,
        depreciationRate: 20,
        manufacturer: 'HP',
        model: 'LaserJet Pro M404dn',
        serialNumber: 'HP2023LJP078',
        warrantyExpiry: '2025-04-20',
        status: 'Active',
        assignedTo: 'HR Department',
        nextService: '2025-04-20',
        notes: 'Network printer for HR department',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-MAC-0005',
        name: 'JCB Backhoe Loader',
        category: 'Machinery',
        department: 'Operations',
        location: 'Punakha Branch',
        purchaseDate: '2020-08-15',
        purchaseValue: 3200000,
        depreciationRate: 12,
        manufacturer: 'JCB',
        model: '3DX',
        serialNumber: 'JCB2020BHL005',
        warrantyExpiry: '2023-08-15',
        status: 'Active',
        assignedTo: 'Construction Team',
        nextService: '2025-02-15',
        notes: 'Multipurpose construction equipment',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-VEH-0003',
        name: 'Tata Super Ace',
        category: 'Vehicles',
        department: 'Operations',
        location: 'Bumthang Office',
        purchaseDate: '2022-07-20',
        purchaseValue: 550000,
        depreciationRate: 15,
        manufacturer: 'Tata Motors',
        model: 'Super Ace Mint',
        serialNumber: 'TATA2022SA003',
        warrantyExpiry: '2025-07-20',
        status: 'Active',
        assignedTo: 'Field Operations',
        nextService: '2025-04-20',
        notes: 'Light commercial vehicle for cargo',
        maintenanceHistory: []
      },
      {
        id: this.generateId(),
        code: 'BT-ITE-0102',
        name: 'Lenovo ThinkPad Laptop',
        category: 'IT Equipment',
        department: 'IT',
        location: 'Thimphu HQ',
        purchaseDate: '2023-05-15',
        purchaseValue: 85000,
        depreciationRate: 20,
        manufacturer: 'Lenovo',
        model: 'ThinkPad T14',
        serialNumber: 'LEN2023TP102',
        warrantyExpiry: '2026-05-15',
        status: 'Active',
        assignedTo: 'Pema Tshering',
        nextService: '2025-05-15',
        notes: 'IT administrator laptop',
        maintenanceHistory: []
      }
    ];
  }

  getEmptyAsset(): Asset {
    return {
      id: '',
      code: '',
      name: '',
      category: '',
      department: '',
      location: '',
      purchaseDate: '',
      purchaseValue: 0,
      depreciationRate: 10,
      manufacturer: '',
      model: '',
      serialNumber: '',
      warrantyExpiry: '',
      status: 'Active',
      assignedTo: '',
      nextService: '',
      notes: '',
      maintenanceHistory: []
    };
  }

  generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  // Filtering and Sorting
  filterAssets(): void {
    this.filteredAssets = this.assets.filter(asset => {
      const matchesSearch = !this.searchTerm ||
        asset.code.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        asset.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        asset.location.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        asset.department.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        asset.assignedTo.toLowerCase().includes(this.searchTerm.toLowerCase());

      const matchesCategory = !this.categoryFilter || asset.category === this.categoryFilter;
      const matchesStatus = !this.statusFilter || asset.status === this.statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });

    this.updatePagination();
  }

  sortBy(field: string): void {
    if (this.sortField === field) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortDirection = 'asc';
    }

    this.filteredAssets.sort((a: any, b: any) => {
      const aVal = a[field];
      const bVal = b[field];

      if (this.sortDirection === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });

    this.updatePagination();
  }

  // Pagination
  updatePagination(): void {
    this.totalPages = Math.ceil(this.filteredAssets.length / this.itemsPerPage);
    this.currentPage = Math.min(this.currentPage, this.totalPages || 1);

    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;

    this.paginatedAssets = this.filteredAssets.slice(start, end);

    this.paginationStart = this.filteredAssets.length === 0 ? 0 : start + 1;
    this.paginationEnd = Math.min(end, this.filteredAssets.length);
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.updatePagination();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.updatePagination();
    }
  }

  // Statistics
  updateStatistics(): void {
    this.totalAssets = this.assets.length;
    this.activeCount = this.assets.filter(a => a.status === 'Active').length;
    this.totalValue = this.assets.reduce((sum, a) => sum + a.purchaseValue, 0);

    const currentTotalValue = this.assets.reduce((sum, a) => sum + this.calculateCurrentValue(a), 0);
    this.depreciatedValue = this.totalValue - currentTotalValue;

    this.maintenanceCount = this.assets.filter(a => a.status === 'Under Maintenance').length;

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    this.dueService = this.assets.filter(a => {
      const serviceDate = new Date(a.nextService);
      return serviceDate <= thirtyDaysFromNow && serviceDate >= now && a.status === 'Active';
    }).length;

    this.overdueService = this.assets.filter(a => {
      const serviceDate = new Date(a.nextService);
      return serviceDate < now && a.status === 'Active';
    }).length;

    this.monthlyMaintenance = this.assets.filter(a => {
      if (a.maintenanceHistory.length === 0) return false;
      const lastMaintenance = new Date(a.maintenanceHistory[a.maintenanceHistory.length - 1].date);
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return lastMaintenance >= monthAgo;
    }).length;
  }

  calculateCurrentValue(asset: Asset): number {
    const purchaseDate = new Date(asset.purchaseDate);
    const now = new Date();
    const years = (now.getTime() - purchaseDate.getTime()) / (365 * 24 * 60 * 60 * 1000);
    const depreciation = asset.purchaseValue * (asset.depreciationRate / 100) * years;
    return Math.max(0, Math.round(asset.purchaseValue - depreciation));
  }

  // UI Methods
  setActiveTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'maintenance') {
      this.filterMaintenance();
    }
  }

  getStatusClass(status: string): string {
    switch(status) {
      case 'Active': return 'active';
      case 'Under Maintenance': return 'maintenance';
      case 'Retired': return 'retired';
      case 'Disposed': return 'disposed';
      default: return '';
    }
  }

  // Asset CRUD
  openAddModal(): void {
    this.editingAsset = false;
    this.currentAsset = this.getEmptyAsset();
    this.showAssetModal = true;
  }

  editAsset(asset: Asset): void {
    this.editingAsset = true;
    this.currentAsset = { ...asset };
    this.showAssetModal = true;
  }

  closeAssetModal(): void {
    this.showAssetModal = false;
    this.currentAsset = this.getEmptyAsset();
  }

  saveAsset(): void {
    if (this.editingAsset) {
      const index = this.assets.findIndex(a => a.id === this.currentAsset.id);
      if (index !== -1) {
        this.assets[index] = { ...this.currentAsset };
      }
    } else {
      this.currentAsset.id = this.generateId();
      this.currentAsset.nextService = this.calculateNextService(this.currentAsset.category);
      this.assets.push({ ...this.currentAsset });
    }

    this.saveAssets();
    this.filterAssets();
    this.updateStatistics();
    this.closeAssetModal();
  }

  deleteAsset(id: string): void {
    if (confirm('Are you sure you want to delete this asset?')) {
      this.assets = this.assets.filter(a => a.id !== id);
      this.saveAssets();
      this.filterAssets();
      this.updateStatistics();
    }
  }

  calculateNextService(category: string): string {
    const now = new Date();
    const months = category === 'Vehicles' || category === 'Machinery' ? 3 :
                  category === 'IT Equipment' ? 6 : 12;

    now.setMonth(now.getMonth() + months);
    return now.toISOString().split('T')[0];
  }

  // Maintenance
  filterMaintenance(): void {
    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    switch(this.maintenanceFilter) {
      case 'due':
        this.maintenanceAssets = this.assets.filter(a => {
          const serviceDate = new Date(a.nextService);
          return serviceDate <= thirtyDaysFromNow && serviceDate >= now;
        });
        break;
      case 'overdue':
        this.maintenanceAssets = this.assets.filter(a => {
          const serviceDate = new Date(a.nextService);
          return serviceDate < now;
        });
        break;
      default:
        this.maintenanceAssets = [...this.assets];
    }
  }

  openMaintenanceModal(): void {
    this.currentMaintenance = {
      assetId: '',
      type: '',
      date: new Date().toISOString().split('T')[0],
      technician: '',
      cost: 0,
      downtime: 0,
      description: ''
    };
    this.showMaintenanceModal = true;
  }

  logMaintenanceForAsset(asset: Asset): void {
    this.currentMaintenance = {
      assetId: asset.id,
      type: 'Preventive',
      date: new Date().toISOString().split('T')[0],
      technician: '',
      cost: 0,
      downtime: 0,
      description: ''
    };
    this.showMaintenanceModal = true;
  }

  closeMaintenanceModal(): void {
    this.showMaintenanceModal = false;
  }

  saveMaintenance(): void {
    const asset = this.assets.find(a => a.id === this.currentMaintenance.assetId);
    if (asset) {
      const maintenanceRecord: MaintenanceRecord = {
        id: this.generateId(),
        ...this.currentMaintenance
      };

      asset.maintenanceHistory.push(maintenanceRecord);
      asset.nextService = this.calculateNextService(asset.category);

      if (this.currentMaintenance.type === 'Emergency' || this.currentMaintenance.type === 'Corrective') {
        asset.status = 'Under Maintenance';
      }

      this.saveAssets();
      this.filterAssets();
      this.updateStatistics();
      this.closeMaintenanceModal();
    }
  }

  getLastMaintenance(asset: Asset): string {
    if (asset.maintenanceHistory.length === 0) {
      return '-';
    }
    return asset.maintenanceHistory[asset.maintenanceHistory.length - 1].date;
  }

  getDaysUntilService(asset: Asset): string {
    const now = new Date();
    const serviceDate = new Date(asset.nextService);
    const days = Math.floor((serviceDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));

    if (days < 0) {
      return `${Math.abs(days)} days overdue`;
    } else if (days === 0) {
      return 'Due today';
    } else {
      return `${days} days`;
    }
  }

  getMaintenanceStatus(asset: Asset): string {
    const now = new Date();
    const serviceDate = new Date(asset.nextService);
    const days = Math.floor((serviceDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));

    if (days < 0) return 'Overdue';
    if (days <= 30) return 'Due Soon';
    return 'On Schedule';
  }

  getMaintenanceStatusClass(asset: Asset): string {
    const status = this.getMaintenanceStatus(asset);
    switch(status) {
      case 'Overdue': return 'overdue';
      case 'Due Soon': return 'due-soon';
      case 'On Schedule': return 'on-schedule';
      default: return '';
    }
  }

  // Export
  exportData(): void {
    const csv = [
      ['Asset Code', 'Name', 'Category', 'Department', 'Location', 'Purchase Date', 'Purchase Value (Nu.)', 'Current Value (Nu.)', 'Status', 'Assigned To'],
      ...this.assets.map(a => [
        a.code,
        a.name,
        a.category,
        a.department,
        a.location,
        a.purchaseDate,
        a.purchaseValue,
        this.calculateCurrentValue(a),
        a.status,
        a.assignedTo
      ])
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assets_export_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  }

  printAssets(): void {
    window.print();
  }

  // Reports
  generateReport(type: string): void {
    let content = '';
    const reportDate = new Date().toLocaleDateString('en-GB');

    switch(type) {
      case 'summary':
        content = this.generateSummaryReport();
        this.currentReport = {
          title: 'Asset Summary Report',
          content: content
        };
        break;

      case 'depreciation':
        content = this.generateDepreciationReport();
        this.currentReport = {
          title: 'Asset Depreciation Report',
          content: content
        };
        break;

      case 'maintenance':
        content = this.generateMaintenanceReport();
        this.currentReport = {
          title: 'Maintenance Report',
          content: content
        };
        break;

      case 'department':
        content = this.generateDepartmentReport();
        this.currentReport = {
          title: 'Department-wise Asset Report',
          content: content
        };
        break;

      case 'location':
        content = this.generateLocationReport();
        this.currentReport = {
          title: 'Location-wise Asset Report',
          content: content
        };
        break;

      case 'category':
        content = this.generateCategoryReport();
        this.currentReport = {
          title: 'Category-wise Asset Report',
          content: content
        };
        break;
    }
  }

  generateSummaryReport(): string {
    const totalCurrentValue = this.assets.reduce((sum, a) => sum + this.calculateCurrentValue(a), 0);
    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Asset Management System - Summary Report</p>
      </div>

      <div class="report-summary">
        <h4>Executive Summary</h4>
        <div class="report-summary-item">
          <span>Total Assets:</span>
          <strong>${this.totalAssets}</strong>
        </div>
        <div class="report-summary-item">
          <span>Active Assets:</span>
          <strong>${this.activeCount}</strong>
        </div>
        <div class="report-summary-item">
          <span>Total Purchase Value:</span>
          <strong>Nu. ${this.totalValue.toLocaleString()}</strong>
        </div>
        <div class="report-summary-item">
          <span>Total Current Value:</span>
          <strong>Nu. ${totalCurrentValue.toLocaleString()}</strong>
        </div>
        <div class="report-summary-item">
          <span>Total Depreciation:</span>
          <strong>Nu. ${this.depreciatedValue.toLocaleString()}</strong>
        </div>
        <div class="report-summary-item">
          <span>Assets Under Maintenance:</span>
          <strong>${this.maintenanceCount}</strong>
        </div>
        <div class="report-summary-item">
          <span>Assets Due for Service:</span>
          <strong>${this.dueService}</strong>
        </div>
        <div class="report-summary-item">
          <span>Overdue for Service:</span>
          <strong>${this.overdueService}</strong>
        </div>
      </div>

      <table class="report-table">
        <thead>
          <tr>
            <th>Asset Code</th>
            <th>Name</th>
            <th>Category</th>
            <th>Location</th>
            <th>Purchase Value</th>
            <th>Current Value</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${this.assets.map(a => `
            <tr>
              <td>${a.code}</td>
              <td>${a.name}</td>
              <td>${a.category}</td>
              <td>${a.location}</td>
              <td>Nu. ${a.purchaseValue.toLocaleString()}</td>
              <td>Nu. ${this.calculateCurrentValue(a).toLocaleString()}</td>
              <td>${a.status}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  generateDepreciationReport(): string {
    const depreciationData = this.assets.map(a => {
      const currentValue = this.calculateCurrentValue(a);
      const depreciation = a.purchaseValue - currentValue;
      const depreciationPercent = (depreciation / a.purchaseValue * 100).toFixed(2);
      return { ...a, currentValue, depreciation, depreciationPercent };
    });

    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Asset Depreciation Analysis Report</p>
      </div>

      <table class="report-table">
        <thead>
          <tr>
            <th>Asset Code</th>
            <th>Name</th>
            <th>Purchase Date</th>
            <th>Purchase Value</th>
            <th>Depreciation Rate</th>
            <th>Current Value</th>
            <th>Total Depreciation</th>
            <th>Depreciation %</th>
          </tr>
        </thead>
        <tbody>
          ${depreciationData.map(a => `
            <tr>
              <td>${a.code}</td>
              <td>${a.name}</td>
              <td>${new Date(a.purchaseDate).toLocaleDateString('en-GB')}</td>
              <td>Nu. ${a.purchaseValue.toLocaleString()}</td>
              <td>${a.depreciationRate}%</td>
              <td>Nu. ${a.currentValue.toLocaleString()}</td>
              <td>Nu. ${a.depreciation.toLocaleString()}</td>
              <td>${a.depreciationPercent}%</td>
            </tr>
          `).join('')}
        </tbody>
        <tfoot>
          <tr style="font-weight: bold;">
            <td colspan="3">Total</td>
            <td>Nu. ${this.totalValue.toLocaleString()}</td>
            <td>-</td>
            <td>Nu. ${(this.totalValue - this.depreciatedValue).toLocaleString()}</td>
            <td>Nu. ${this.depreciatedValue.toLocaleString()}</td>
            <td>${((this.depreciatedValue / this.totalValue) * 100).toFixed(2)}%</td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  generateMaintenanceReport(): string {
    const now = new Date();
    const maintenanceData = this.assets.map(a => {
      const lastMaintenance = a.maintenanceHistory.length > 0
        ? a.maintenanceHistory[a.maintenanceHistory.length - 1]
        : null;
      const nextServiceDate = new Date(a.nextService);
      const daysUntil = Math.floor((nextServiceDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
      const status = daysUntil < 0 ? 'Overdue' : daysUntil <= 30 ? 'Due Soon' : 'On Schedule';

      return {
        ...a,
        lastMaintenance,
        daysUntil,
        maintenanceStatus: status
      };
    });

    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Asset Maintenance Schedule Report</p>
      </div>

      <div class="report-summary">
        <h4>Maintenance Summary</h4>
        <div class="report-summary-item">
          <span>Assets Overdue for Service:</span>
          <strong>${maintenanceData.filter(a => a.maintenanceStatus === 'Overdue').length}</strong>
        </div>
        <div class="report-summary-item">
          <span>Assets Due Soon (30 days):</span>
          <strong>${maintenanceData.filter(a => a.maintenanceStatus === 'Due Soon').length}</strong>
        </div>
        <div class="report-summary-item">
          <span>Assets On Schedule:</span>
          <strong>${maintenanceData.filter(a => a.maintenanceStatus === 'On Schedule').length}</strong>
        </div>
      </div>

      <h4>Maintenance Schedule</h4>
      <table class="report-table">
        <thead>
          <tr>
            <th>Asset Code</th>
            <th>Name</th>
            <th>Category</th>
            <th>Last Maintenance</th>
            <th>Next Service</th>
            <th>Days Until</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${maintenanceData.map(a => `
            <tr>
              <td>${a.code}</td>
              <td>${a.name}</td>
              <td>${a.category}</td>
              <td>${a.lastMaintenance ? new Date(a.lastMaintenance.date).toLocaleDateString('en-GB') : 'N/A'}</td>
              <td>${new Date(a.nextService).toLocaleDateString('en-GB')}</td>
              <td>${a.daysUntil < 0 ? `${Math.abs(a.daysUntil)} days overdue` : `${a.daysUntil} days`}</td>
              <td>${a.maintenanceStatus}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      ${this.assets.some(a => a.maintenanceHistory.length > 0) ? `
        <h4>Recent Maintenance History</h4>
        <table class="report-table">
          <thead>
            <tr>
              <th>Asset Code</th>
              <th>Asset Name</th>
              <th>Date</th>
              <th>Type</th>
              <th>Technician</th>
              <th>Cost (Nu.)</th>
              <th>Downtime (hrs)</th>
            </tr>
          </thead>
          <tbody>
            ${this.assets.filter(a => a.maintenanceHistory.length > 0).map(a =>
              a.maintenanceHistory.map(m => `
                <tr>
                  <td>${a.code}</td>
                  <td>${a.name}</td>
                  <td>${new Date(m.date).toLocaleDateString('en-GB')}</td>
                  <td>${m.type}</td>
                  <td>${m.technician}</td>
                  <td>${m.cost.toLocaleString()}</td>
                  <td>${m.downtime}</td>
                </tr>
              `).join('')
            ).join('')}
          </tbody>
        </table>
      ` : ''}
    `;
  }

  generateDepartmentReport(): string {
    const departments = [...new Set(this.assets.map(a => a.department))];
    const departmentData = departments.map(dept => {
      const deptAssets = this.assets.filter(a => a.department === dept);
      const totalValue = deptAssets.reduce((sum, a) => sum + a.purchaseValue, 0);
      const currentValue = deptAssets.reduce((sum, a) => sum + this.calculateCurrentValue(a), 0);
      return {
        department: dept,
        count: deptAssets.length,
        totalValue,
        currentValue,
        assets: deptAssets
      };
    });

    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Department-wise Asset Distribution Report</p>
      </div>

      <div class="report-summary">
        <h4>Department Summary</h4>
        ${departmentData.map(d => `
          <div class="report-summary-item">
            <span>${d.department}:</span>
            <strong>${d.count} assets (Nu. ${d.totalValue.toLocaleString()})</strong>
          </div>
        `).join('')}
      </div>

      ${departmentData.map(d => `
        <h4>${d.department} Department</h4>
        <p>Total Assets: ${d.count} | Purchase Value: Nu. ${d.totalValue.toLocaleString()} | Current Value: Nu. ${d.currentValue.toLocaleString()}</p>
        <table class="report-table">
          <thead>
            <tr>
              <th>Asset Code</th>
              <th>Name</th>
              <th>Category</th>
              <th>Location</th>
              <th>Purchase Value</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${d.assets.map(a => `
              <tr>
                <td>${a.code}</td>
                <td>${a.name}</td>
                <td>${a.category}</td>
                <td>${a.location}</td>
                <td>Nu. ${a.purchaseValue.toLocaleString()}</td>
                <td>${a.status}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `).join('')}
    `;
  }

  generateLocationReport(): string {
    const locations = [...new Set(this.assets.map(a => a.location))];
    const locationData = locations.map(loc => {
      const locAssets = this.assets.filter(a => a.location === loc);
      const totalValue = locAssets.reduce((sum, a) => sum + a.purchaseValue, 0);
      const currentValue = locAssets.reduce((sum, a) => sum + this.calculateCurrentValue(a), 0);
      return {
        location: loc,
        count: locAssets.length,
        totalValue,
        currentValue,
        assets: locAssets
      };
    });

    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Location-wise Asset Distribution Report</p>
      </div>

      <div class="report-summary">
        <h4>Location Summary</h4>
        ${locationData.map(l => `
          <div class="report-summary-item">
            <span>${l.location}:</span>
            <strong>${l.count} assets (Nu. ${l.totalValue.toLocaleString()})</strong>
          </div>
        `).join('')}
      </div>

      ${locationData.map(l => `
        <h4>${l.location}</h4>
        <p>Total Assets: ${l.count} | Purchase Value: Nu. ${l.totalValue.toLocaleString()} | Current Value: Nu. ${l.currentValue.toLocaleString()}</p>
        <table class="report-table">
          <thead>
            <tr>
              <th>Asset Code</th>
              <th>Name</th>
              <th>Category</th>
              <th>Department</th>
              <th>Purchase Value</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${l.assets.map(a => `
              <tr>
                <td>${a.code}</td>
                <td>${a.name}</td>
                <td>${a.category}</td>
                <td>${a.department}</td>
                <td>Nu. ${a.purchaseValue.toLocaleString()}</td>
                <td>${a.status}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `).join('')}
    `;
  }

  generateCategoryReport(): string {
    const categories = [...new Set(this.assets.map(a => a.category))];
    const categoryData = categories.map(cat => {
      const catAssets = this.assets.filter(a => a.category === cat);
      const totalValue = catAssets.reduce((sum, a) => sum + a.purchaseValue, 0);
      const currentValue = catAssets.reduce((sum, a) => sum + this.calculateCurrentValue(a), 0);
      return {
        category: cat,
        count: catAssets.length,
        totalValue,
        currentValue,
        assets: catAssets
      };
    });

    return `
      <div class="report-summary">
        <h4>Report Generated: ${new Date().toLocaleDateString('en-GB')}</h4>
        <p><strong>NGN Technologies</strong></p>
        <p>Category-wise Asset Report</p>
      </div>

      <div class="report-summary">
        <h4>Category Summary</h4>
        ${categoryData.map(c => `
          <div class="report-summary-item">
            <span>${c.category}:</span>
            <strong>${c.count} assets (Nu. ${c.totalValue.toLocaleString()})</strong>
          </div>
        `).join('')}
      </div>

      ${categoryData.map(c => `
        <h4>${c.category}</h4>
        <p>Total Assets: ${c.count} | Purchase Value: Nu. ${c.totalValue.toLocaleString()} | Current Value: Nu. ${c.currentValue.toLocaleString()}</p>
        <table class="report-table">
          <thead>
            <tr>
              <th>Asset Code</th>
              <th>Name</th>
              <th>Department</th>
              <th>Location</th>
              <th>Purchase Value</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${c.assets.map(a => `
              <tr>
                <td>${a.code}</td>
                <td>${a.name}</td>
                <td>${a.department}</td>
                <td>${a.location}</td>
                <td>Nu. ${a.purchaseValue.toLocaleString()}</td>
                <td>${a.status}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `).join('')}
    `;
  }

  closeReport(): void {
    this.currentReport = null;
  }

  printReport(): void {
    window.print();
  }

  exportReport(): void {
    alert('PDF export functionality would be implemented here with a PDF library like jsPDF');
  }
}
