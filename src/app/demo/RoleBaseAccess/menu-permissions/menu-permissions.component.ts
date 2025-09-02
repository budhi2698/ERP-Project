import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { NgbModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import Swal from 'sweetalert2';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community'; 
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';
import { MenuPermissionService, MenuPermission } from '../../../services/menu-permission.service';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

@Component({
  selector: 'app-menu-permissions',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    NgbModule,
    AgGridModule
  ],
  templateUrl: './menu-permissions.component.html',
  styleUrls: ['./menu-permissions.component.scss']
})
export class MenuPermissionsComponent implements OnInit {
  permissions: MenuPermission[] = [];
  filteredPermissions: MenuPermission[] = [];
  userAccounts: any[] = [];
  filteredUserAccounts: any[] = [];
  currentPermission: MenuPermission | null = null;
  userPermissions: {[key: string]: MenuPermission[]} = {}; // Cache for user permissions
  employeeNames: {[key: string]: string} = {}; // Cache for employee names
  
  form: FormGroup;
  isEditMode = false;
  searchQuery = '';
  
  isLoading = false;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: any[] = [];
  
  columnDefs: ColDef[] = [
    {
      headerName: 'Employee Name',
      field: 'employeeName',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 150
    },
    {
      headerName: 'Username',
      field: 'username',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 120
    },
    {
      headerName: 'Email',
      field: 'email',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 200
    },
    {
      headerName: 'Account Status',
      field: 'accountStatus',
      sortable: true,
      filter: true,
      width: 130,
      cellRenderer: (params: any) => {
        const status = params.value;
        const badgeClass = status === 'Active' ? 'bg-success' : 'bg-danger';
        return `<span class="badge ${badgeClass}">${status}</span>`;
      }
    },
    {
      headerName: 'Permission Types',
      field: 'permissionTypes',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 150,
      cellRenderer: (params: any) => {
        return params.value || '<span class="text-muted">No permissions</span>';
      }
    },
    {
      headerName: 'Active',
      field: 'hasActivePermissions',
      sortable: true,
      filter: true,
      width: 100,
      cellRenderer: (params: any) => {
        if (params.data.userPermissions && params.data.userPermissions.length > 0) {
          const hasActive = params.value;
          const badgeClass = hasActive ? 'bg-success' : 'bg-danger';
          const text = hasActive ? 'Yes' : 'No';
          return `<span class="badge ${badgeClass}">${text}</span>`;
        }
        return '<span class="text-muted">-</span>';
      }
    },
    {
      headerName: 'Actions',
      field: 'actions',
      sortable: false,
      filter: false,
      width: 100,
      pinned: 'right',
      cellRenderer: (params: any) => {
        return `
          <div class="action-buttons">
            <button class="btn btn-sm btn-primary edit-btn" 
                    data-action="view" 
                    data-user-id="${params.data.userId}"
                    title="View RBAC">
              <i class="bi bi-eye"></i>
            </button>
          </div>
        `;
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    sortable: true,
    filter: true
  };

  gridOptions = {
    pagination: true,
    paginationPageSize: 10,
    domLayout: 'autoHeight',
    suppressRowClickSelection: true,
    rowSelection: 'single',
    animateRows: true,
    onCellClicked: (event: any) => this.onCellClicked(event)
  };

  @ViewChild('permissionModal') private permissionModalRef!: TemplateRef<any>;
  private modalRef: any;

  constructor(
    private fb: FormBuilder,
    private modalService: NgbModal,
    private menuPermissionService: MenuPermissionService,
    private router: Router
  ) {
    this.form = this.fb.group({
      userId: ['', Validators.required],
      menuId: ['', Validators.required],
      menuName: ['', Validators.required],
      actionNames: ['', Validators.required],
      permissionType: ['', Validators.required],
      isActive: [true]
    });
  }

  ngOnInit(): void {
    this.loadPermissions();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
  }

  onCellClicked(event: any): void {
    const clickedElement = event.event.target.closest('[data-action]');
    if (!clickedElement) {
      return;
    }
    const action = clickedElement.getAttribute('data-action');
    const userId = clickedElement.getAttribute('data-user-id');
    
    if (action === 'view' && userId) {
      this.router.navigate(['/rbac'], {
        queryParams: { userId: userId, menuId: 'all' }
      });
    }
  }

  loadPermissions(): void {
    this.isLoading = true;
    // First load user accounts
    this.menuPermissionService.getAllUserAccounts().subscribe({
      next: (accounts) => {
        this.userAccounts = accounts;
        this.filteredUserAccounts = [...this.userAccounts];
        
        // Fetch employee names for all accounts
        this.userAccounts.forEach(account => {
          if (account.empId) {
            this.menuPermissionService.getEmployeeName(account.empId).subscribe(name => {
              this.employeeNames[account.empId] = name;
            });
          }
        });
        
        // Then load permissions
        this.menuPermissionService.getMenuPermissions().subscribe({
          next: (permissions) => {
            this.permissions = permissions;
            this.filteredPermissions = [...this.permissions];
            this.groupPermissionsByUser();
            this.prepareRowData();
            this.isLoading = false;
          },
          error: (error) => {
            console.error('Error loading permissions:', error);
            this.isLoading = false;
            Swal.fire('Error', 'Failed to load permissions', 'error');
          }
        });
      },
      error: (error) => {
        console.error('Error loading user accounts:', error);
        this.isLoading = false;
        Swal.fire('Error', 'Failed to load user accounts', 'error');
      }
    });
  }

  groupPermissionsByUser(): void {
    this.userPermissions = this.userAccounts.reduce((acc, user) => {
      const userPerms = this.permissions.filter(p => p.userId === user.userId);
      if (userPerms.length > 0) {
        acc[user.userId] = userPerms;
      }
      return acc;
    }, {} as {[key: string]: MenuPermission[]});
  }

  prepareRowData(): void {
    this.rowData = this.filteredUserAccounts.map(user => ({
      ...user,
      employeeName: this.employeeNames[user.empId] || 'N/A',
      userPermissions: this.getUserPermissions(user.userId),
      permissionTypes: this.getPermissionTypes(this.getUserPermissions(user.userId)),
      hasActivePermissions: this.hasAnyActivePermission(this.getUserPermissions(user.userId)),
      actionNames: this.getActionNames(this.getUserPermissions(user.userId))
    }));
  }

  applySearch(): void {
    if (!this.searchQuery.trim()) {
      this.filteredUserAccounts = [...this.userAccounts];
      this.prepareRowData();
      return;
    }

    const query = this.searchQuery.toLowerCase().trim();
    this.filteredUserAccounts = this.userAccounts.filter(user => 
      user.username.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query) ||
      user.accountStatus.toLowerCase().includes(query) ||
      (this.employeeNames[user.empId] && this.employeeNames[user.empId].toLowerCase().includes(query))
    );
    
    this.prepareRowData();
    
    // Apply quick filter to AG Grid
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  hasAnyActivePermission(permissions: MenuPermission[]): boolean {
    return permissions.some(p => p.isActive);
  }

  getActiveStatusText(permissions: MenuPermission[]): string {
    return this.hasAnyActivePermission(permissions) ? 'Yes' : 'No';
  }

  getActiveStatusClass(permissions: MenuPermission[]): string {
    return this.hasAnyActivePermission(permissions) ? 'bg-success' : 'bg-danger';
  }

  getUserPermissions(userId: string): MenuPermission[] {
    return this.userPermissions[userId] || [];
  }

  getPermissionTypes(permissions: MenuPermission[]): string {
    return [...new Set(permissions.map(p => p.permissionType))].join(', ');
  }

  getActionNames(permissions: MenuPermission[]): string {
    return [...new Set(permissions.flatMap(p => p.actionNames))].join(', ');
  }

  openAddModal(): void {
    this.isEditMode = false;
    this.currentPermission = null;
    this.form.reset({
      isActive: true
    });
    this.modalRef = this.modalService.open(this.permissionModalRef, { size: 'lg' });
  }

  openEditModal(permission: MenuPermission): void {
    this.isEditMode = true;
    this.currentPermission = permission;
    
    this.form.patchValue({
      userId: permission.userId,
      menuId: permission.menuId,
      menuName: permission.menuName,
      actionNames: permission.actionNames.join(', '),
      permissionType: permission.permissionType,
      isActive: permission.isActive
    });
    
    this.modalRef = this.modalService.open(this.permissionModalRef, { size: 'lg' });
  }

  savePermission(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const formData = this.form.value;
    const permissionData: Partial<MenuPermission> = {
      ...formData,
      actionNames: formData.actionNames.split(',').map((action: string) => action.trim()),
      grantedBy: 'current-user-id', // Replace with actual user ID
      grantedByUsername: 'Current User', // Replace with actual username
      grantedDate: new Date().toISOString()
    };

    const operation = this.isEditMode 
      ? this.menuPermissionService.updateMenuPermission(this.currentPermission!.permissionId, permissionData)
      : this.menuPermissionService.createMenuPermission(permissionData);

    operation.subscribe({
      next: (permission) => {
        this.showSuccess(`Permission ${this.isEditMode ? 'updated' : 'created'} successfully`);
        this.loadPermissions();
        this.modalRef.close();
      },
      error: (error) => {
        console.error('Error saving permission:', error);
        Swal.fire('Error', `Failed to ${this.isEditMode ? 'update' : 'create'} permission`, 'error');
      }
    });
  }

  confirmDelete(permissionId: string): void {
    Swal.fire({
      title: 'Are you sure?',
      text: 'You will not be able to recover this permission!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, keep it',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((result) => {
      if (result.isConfirmed) {
        this.deletePermission(permissionId);
      }
    });
  }

  deletePermission(permissionId: string): void {
    this.menuPermissionService.deleteMenuPermission(permissionId).subscribe({
      next: () => {
        this.showSuccess('Permission deleted successfully');
        this.loadPermissions();
      },
      error: (error) => {
        console.error('Error deleting permission:', error);
        Swal.fire('Error', 'Failed to delete permission', 'error');
      }
    });
  }

  togglePermissionStatus(permissionId: string, isActive: boolean): void {
    this.menuPermissionService.togglePermissionStatus(permissionId, isActive).subscribe({
      next: (permission) => {
        this.showSuccess(`Permission ${isActive ? 'activated' : 'deactivated'} successfully`);
        this.loadPermissions();
      },
      error: (error) => {
        console.error('Error toggling permission status:', error);
        Swal.fire('Error', 'Failed to toggle permission status', 'error');
      }
    });
  }

  private showSuccess(message: string): void {
    Swal.fire({
      icon: 'success',
      title: 'Success',
      text: message,
      timer: 2000,
      showConfirmButton: false
    });
  }
}