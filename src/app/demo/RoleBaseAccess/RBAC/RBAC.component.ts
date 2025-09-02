import { Component, signal, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MenuHierarchyService } from '../../../services/menu-hierarchy.service';
import { Observable, forkJoin } from 'rxjs';
import { MenuPermissionService } from '../../../services/menu-permission.service';
import { AuthService } from '../../../core/services/auth.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import Swal from 'sweetalert2';

interface PermissionGroup {
  id: string;
  name: string;
  expanded: boolean;
  icon?: string;
  subGroups?: PermissionSubGroup[];
  permissions?: {
    view: boolean;
    create: boolean;
    update: boolean;
    delete: boolean;
    export: boolean;
    approve?: boolean;
  };
  selected?: boolean;
  hasAccess?: boolean;
}

interface PermissionChange {
  menuId: string;
  oldPermissions: any;
  newPermissions: any;
  groupName?: string;
}

interface PermissionSubGroup {
  id: string;
  name: string;
  selected?: boolean;
  permissions: {
    view: boolean;
    create: boolean;
    update: boolean;
    delete: boolean;
    export: boolean;
    approve?: boolean;
  };
  hasAccess?: boolean;
}

interface User {
  userId: string;
  username: string;
  email: string;
}

interface UserRole {
  roleId: string;
  orgId: string;
  roleName: string;
  roleCode: string;
  roleDescription: string;
  isActive: boolean;
  createdDate: string;
  modifiedDate: string;
}

@Component({
  selector: 'app-RBAC',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './RBAC.component.html',
  styleUrls: ['./RBAC.component.scss']
})
export class RBACComponent implements OnInit {
  private menuHierarchyService = inject(MenuHierarchyService);
  private menuPermissionService = inject(MenuPermissionService);
  private authService = inject(AuthService);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  
  permissionGroups = signal<PermissionGroup[]>([]);
  selectedGroup = signal<PermissionGroup | null>(null);
  selectedSubGroup = signal<PermissionSubGroup | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  userId: string | null = null;
  selectedMenuId: string | null = null;
  selectedMenuIds: string[] = [];
  isMultiModuleSelection = false;
  
  private permissionChanges: PermissionChange[] = [];

  isEditMode = false;
  originalPermissionGroups: PermissionGroup[] = [];
  permissionType: string = 'GRANT';
  expiryDate: string | null = null;
  expiryTime: string = '00:00';
  isActive: boolean = true;
  showExpiryDate = true;
  minDate = new Date().toISOString().split('T')[0];
  currentUser: User | null = null;
  userRole: UserRole | null = null;
  isNewUser = false;

  private existingPermissions = new Map<string, any>();

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    this.route.queryParams.subscribe(params => {
      this.userId = params['userId'];
      this.selectedMenuId = params['menuId'];
      
      if (this.userId) {
        this.loadUserPermissions().then(() => {
          if (this.isNewUser) {
            this.fetchAssignedRoleForNewUser();
          }
        });
      } else {
        this.loadMenuHierarchy();
      }
    });
  }

  private fetchAssignedRoleForNewUser() {
    if (!this.userId) {
      console.warn('No userId available to fetch assigned role.');
      return;
    }

    this.http.get<any[]>(`${environment.apiUrl}/api/auth/user-accounts/all`).subscribe({
      next: (userAccounts) => {
        const currentUserAccount = userAccounts.find(account => account.userId === this.userId);
        if (currentUserAccount && currentUserAccount.roleId) {
          this.http.get<UserRole>(`${environment.apiUrl}/api/v1/user-roles/${currentUserAccount.roleId}`).subscribe({
            next: (roleDetails) => {
              this.userRole = roleDetails;
            },
            error: (err) => {
              console.error('Failed to fetch role details for new user:', err);
              this.error.set('Failed to load user role details for new user.');
            }
          });
        } else {
          console.warn('User account or roleId not found for:', this.userId);
          this.error.set('User account or role information not found.');
        }
      },
      error: (err) => {
        console.error('Failed to fetch all user accounts:', err);
        this.error.set('Failed to load user accounts.');
      }
    });
  }

  private normalizeActionName(action: string): string {
    return action.toLowerCase();
  }
  
  private hasPermission(permissions: any[], action: string): boolean {
    return permissions.some(p => 
      p.actionNames.some((a: string) => 
        a.toLowerCase() === action.toLowerCase()
      )
    );
  }

  selectGroup(group: PermissionGroup) {
    this.selectedGroup.set(group);
    this.selectedSubGroup.set(null);
    
    // If group has no subgroups, show its permissions directly
    if (!group.subGroups || group.subGroups.length === 0) {
      // Already selected, permissions will be shown
    }
  }

  selectSubGroup(subGroup: PermissionSubGroup) {
    this.selectedSubGroup.set(subGroup);
  }

  togglePermission(type: 'group' | 'subgroup', permissionKey: string) {
    if (!this.isEditMode) return;

    if (type === 'group' && this.selectedGroup()) {
      const group = this.selectedGroup()!;
      if (group.permissions) {
        group.permissions[permissionKey as keyof typeof group.permissions] = 
          !group.permissions[permissionKey as keyof typeof group.permissions];
        this.updateGroupAccess(group);
      }
    } else if (type === 'subgroup' && this.selectedSubGroup()) {
      const subGroup = this.selectedSubGroup()!;
      subGroup.permissions[permissionKey as keyof typeof subGroup.permissions] = 
        !subGroup.permissions[permissionKey as keyof typeof subGroup.permissions];
      this.updateSubGroupAccess(subGroup);
    }
  }

  private updateGroupAccess(group: PermissionGroup) {
    if (group.permissions) {
      // Fix: Check if any permission is true to determine hasAccess
      group.hasAccess = Object.values(group.permissions).some(permission => permission === true);
      group.selected = group.hasAccess; // Update selected based on hasAccess
    }
    
    // Update the permissionGroups signal to reflect changes
    const groups = this.permissionGroups();
    const groupIndex = groups.findIndex(g => g.id === group.id);
    if (groupIndex !== -1) {
      groups[groupIndex] = group;
      this.permissionGroups.set([...groups]);
    }
  }

  private updateSubGroupAccess(subGroup: PermissionSubGroup) {
    // Fix: Check if any permission is true to determine hasAccess
    subGroup.hasAccess = Object.values(subGroup.permissions).some(permission => permission === true);
    subGroup.selected = subGroup.hasAccess; // Update selected based on hasAccess
    
    // Update the parent group's hasAccess status
    const groups = this.permissionGroups();
    const parentGroup = groups.find(g => g.subGroups?.some(sg => sg.id === subGroup.id));
    if (parentGroup && parentGroup.subGroups) {
      const subGroupIndex = parentGroup.subGroups.findIndex(sg => sg.id === subGroup.id);
      if (subGroupIndex !== -1) {
        parentGroup.subGroups[subGroupIndex] = subGroup;
        // Fix: Parent group has access if ANY subgroup has access
        parentGroup.hasAccess = parentGroup.subGroups.some(sg => sg.hasAccess);
        parentGroup.selected = parentGroup.hasAccess;
        this.permissionGroups.set([...groups]);
      }
    }
  }

  loadUserPermissions(): Promise<void> {
    return new Promise((resolve) => {
      this.loading.set(true);
      this.error.set(null);
      
      this.menuPermissionService.getUserPermissions(this.userId!, false).subscribe({
        next: (permissions) => {
          this.isNewUser = permissions.length === 0;
          
          const selectedPermission = permissions.find(p => p.menuId === this.selectedMenuId);
          if (selectedPermission && selectedPermission.expiryDate) {
            const expiryDate = new Date(selectedPermission.expiryDate);
            this.expiryDate = expiryDate.toISOString().split('T')[0];
            this.expiryTime = `${this.padZero(expiryDate.getHours())}:${this.padZero(expiryDate.getMinutes())}`;
          }
          
          this.menuHierarchyService.getMenuHierarchy().subscribe({
            next: (menuItems) => {
              const groups = this.transformMenuToPermissionGroups(menuItems, permissions);
              this.permissionGroups.set(groups);
              
              // Auto-select first group if available
              if (groups.length > 0) {
                this.selectGroup(groups[0]);
              }
              
              this.loading.set(false);
              resolve();
            },
            error: (err) => {
              this.error.set('Failed to load menu hierarchy. Please try again later.');
              this.loading.set(false);
              resolve();
            }
          });
        },
        error: (err) => {
          this.error.set('Failed to load user permissions. Please try again later.');
          this.loading.set(false);
          resolve();
        }
      });
    });
  }

  private loadFullMenuHierarchy() {
    this.loading.set(true);
    this.error.set(null);
    
    this.menuHierarchyService.getMenuHierarchy().subscribe({
      next: (menuItems) => {
        // Get current permissions before transforming
        const currentGroups = this.permissionGroups();
        
        const groups = menuItems
          .filter(menu => menu.isActive)
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map(menu => {
            // Find existing group if it exists
            const existingGroup = currentGroups.find(g => g.id === menu.menuId);
            
            const group: PermissionGroup = {
              id: menu.menuId,
              name: menu.menuName,
              expanded: false,
              icon: menu.menuIndication,
              subGroups: menu.children 
                ? menu.children
                    .filter(child => child.isActive)
                    .sort((a, b) => a.displayOrder - b.displayOrder)
                    .map(child => {
                      // Find existing subGroup if it exists
                      const existingSubGroup = existingGroup?.subGroups?.find(sg => sg.id === child.menuId);
                      
                      const subGroup: PermissionSubGroup = {
                        id: child.menuId,
                        name: child.menuName,
                        selected: existingSubGroup?.selected || false,
                        permissions: {
                          view: existingSubGroup?.permissions.view || false,
                          create: existingSubGroup?.permissions.create || false,
                          update: existingSubGroup?.permissions.update || false,
                          delete: existingSubGroup?.permissions.delete || false,
                          export: existingSubGroup?.permissions.export || false,
                          approve: existingSubGroup?.permissions.approve || false
                        }
                      };
                      
                      // Fix: Update hasAccess based on permissions
                      subGroup.hasAccess = Object.values(subGroup.permissions).some(p => p === true);
                      
                      return subGroup;
                    })
                : undefined,
              permissions: !menu.children 
                ? {
                    view: existingGroup?.permissions?.view || false,
                    create: existingGroup?.permissions?.create || false,
                    update: existingGroup?.permissions?.update || false,
                    delete: existingGroup?.permissions?.delete || false,
                    export: existingGroup?.permissions?.export || false,
                    approve: existingGroup?.permissions?.approve || false
                  } 
                : undefined,
            };
            
            // Fix: Update hasAccess based on permissions or subgroups
            if (group.permissions) {
              group.hasAccess = Object.values(group.permissions).some(p => p === true);
            } else if (group.subGroups) {
              group.hasAccess = group.subGroups.some(sg => sg.hasAccess);
            } else {
              group.hasAccess = false;
            }
            
            return group;
          });
        
        this.permissionGroups.set(groups);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load menu hierarchy. Please try again later.');
        this.loading.set(false);
      }
    });
  }
  
  private padZero(num: number): string {
    return num < 10 ? `0${num}` : num.toString();
  }

  private formatDateTime(dateStr: string | null, timeStr: string): string | null {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    const [hours, minutes] = timeStr.split(':').map(Number);
    date.setHours(hours, minutes);
    return date.toISOString();
  }

  loadMenuHierarchy() {
    this.loading.set(true);
    this.error.set(null);
    
    this.menuHierarchyService.getMenuHierarchy().subscribe({
      next: (menuItems) => {
        const groups = this.transformMenuToPermissionGroups(menuItems, []);
        this.permissionGroups.set(groups);
        
        // Auto-select first group if available
        if (groups.length > 0) {
          this.selectGroup(groups[0]);
        }
        
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load menu hierarchy. Please try again later.');
        this.loading.set(false);
      }
    });
  }

  private transformMenuToPermissionGroups(menuItems: any[], userPermissions: any[]): PermissionGroup[] {
    return menuItems
      .filter(menu => menu.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(menu => {
        const menuPermissions = userPermissions.filter(p => p.menuId === menu.menuId);
        
        const group: PermissionGroup = {
          id: menu.menuId,
          name: menu.menuName,
          expanded: false,
          icon: menu.menuIndication,
          subGroups: menu.children 
            ? menu.children
                .filter(child => child.isActive)
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map(child => {
                  const childPerms = userPermissions.filter(p => p.menuId === child.menuId);
                  const subGroup: PermissionSubGroup = {
                    id: child.menuId,
                    name: child.menuName,
                    selected: false,
                    permissions: {
                      view: this.hasPermission(childPerms, 'view'),
                      create: this.hasPermission(childPerms, 'create'),
                      update: this.hasPermission(childPerms, 'update'),
                      delete: this.hasPermission(childPerms, 'delete'),
                      export: this.hasPermission(childPerms, 'export'),
                      approve: this.hasPermission(childPerms, 'approve')
                    }
                  };
                  
                  // Set hasAccess for subgroup based on actual permissions
                  subGroup.hasAccess = Object.values(subGroup.permissions).some(permission => permission === true);
                  subGroup.selected = subGroup.hasAccess;
                  
                  return subGroup;
                })
            : undefined,
          permissions: !menu.children ? {
            view: this.hasPermission(menuPermissions, 'view'),
            create: this.hasPermission(menuPermissions, 'create'),
            update: this.hasPermission(menuPermissions, 'update'),
            delete: this.hasPermission(menuPermissions, 'delete'),
            export: this.hasPermission(menuPermissions, 'export'),
            approve: this.hasPermission(menuPermissions, 'approve')
          } : undefined
        };
        
        // Set hasAccess for group based on actual permissions or subgroups
        if (group.permissions) {
          group.hasAccess = Object.values(group.permissions).some(permission => permission === true);
        } else if (group.subGroups) {
          group.hasAccess = group.subGroups.some(subGroup => subGroup.hasAccess);
        } else {
          group.hasAccess = false;
        }
        
        group.selected = group.hasAccess;
        
        return group;
      }) as PermissionGroup[];
  }
  
  toggleEditMode() {
    this.isEditMode = !this.isEditMode;
    
    if (this.isEditMode) {
      this.originalPermissionGroups = JSON.parse(JSON.stringify(this.permissionGroups()));
      this.permissionChanges = [];
        
      if (this.isNewUser && this.userRole) {
        this.isMultiModuleSelection = true;
        this.applyDefaultPermissions(this.userRole.roleCode || this.userRole.roleName);
      }
    } else {
      this.permissionGroups.set(this.originalPermissionGroups);
      this.selectedMenuIds = [];
      this.isMultiModuleSelection = false;
      this.expiryDate = null;
      this.expiryTime = '00:00';
    }
  }

  // Apply default permissions based on role - All permissions set to false by default
  applyDefaultPermissions(role: string) {
    this.loadFullMenuHierarchy();
    this.selectedMenuIds = []; // Reset selected menus
    
    setTimeout(() => {
      const groups = this.permissionGroups();
      const roleUpper = role?.toUpperCase() || '';
      
      // Set all permissions to false by default for all roles
      groups.forEach(group => {
        // Reset group permissions to false
        if (group.permissions) {
          group.permissions = {
            view: false,
            create: false,
            update: false,
            delete: false,
            export: false,
            approve: false
          };
        }
        group.selected = false;
        group.hasAccess = false;
        
        // Reset all subgroups
        if (group.subGroups) {
          group.subGroups.forEach(subGroup => {
            subGroup.permissions = {
              view: false,
              create: false,
              update: false,
              delete: false,
              export: false,
              approve: subGroup.permissions?.approve !== undefined ? false : undefined
            };
            subGroup.selected = false;
            subGroup.hasAccess = false;
          });
        }
      });
      
      // Apply role-specific permissions if needed
      if (roleUpper.includes('ADMIN') || roleUpper.includes('HR')) {
        // For admin/HR, set all permissions to true
        groups.forEach(group => {
          if (group.permissions) {
            group.permissions = {
              view: true,
              create: true,
              update: true,
              delete: true,
              export: true,
              approve: true
            };
            group.hasAccess = true;
            group.selected = true;
            this.selectedMenuIds.push(group.id);
          }
          
          if (group.subGroups) {
            group.subGroups.forEach(subGroup => {
              subGroup.permissions = {
                view: true,
                create: true,
                update: true,
                delete: true,
                export: true,
                approve: subGroup.permissions?.approve !== undefined ? true : undefined
              };
              subGroup.selected = true;
              subGroup.hasAccess = true;
              this.selectedMenuIds.push(subGroup.id);
            });
            group.hasAccess = true;
            group.selected = true;
            if (!this.selectedMenuIds.includes(group.id)) {
              this.selectedMenuIds.push(group.id);
            }
          }
        });
      } else if (roleUpper.includes('EMPLOYEE')) {
        // Employee specific permissions with selected submodules
        const employeeSubmoduleAccess: {[key: string]: {submodules?: string[], permissions: any}} = {
          'employee': {
            submodules: ['personal information'],
            permissions: {view: true, create: false, update: true, delete: false, export: true, approve: false}
          },
          'leave': {
            submodules: ['leave allocation', 'leave list'],
            permissions: {view: true, create: true, update: false, delete: false, export: true, approve: false}
          },
          'attendance': {
            submodules: ['monthly attendance', 'daily attendance list'],
            permissions: {view: true, create: true, update: false, delete: false, export: true, approve: false}
          },
          'payroll': {
            submodules: ['salary details', 'salary revision'],
            permissions: {view: true, create: false, update: false, delete: false, export: true, approve: false}
          },
          'separation': {
            submodules: ['separation list'],
            permissions: {view: true, create: true, update: false, delete: false, export: true, approve: false}
          },
          'document': {
            permissions: {view: true, create: true, update: false, delete: false, export: true, approve: false},
            submodules: []
          }
        };

        groups.forEach(group => {
          const groupName = group.name.toLowerCase();
          
          // Check if this group has specific configuration for employees
          const matchedGroup = Object.keys(employeeSubmoduleAccess).find(key => 
            groupName === key.toLowerCase().trim() || groupName.includes(key.toLowerCase().trim())
          );

          if (matchedGroup) {
            const moduleConfig = employeeSubmoduleAccess[matchedGroup];
            
            // For groups with submodules
            if (moduleConfig.submodules && moduleConfig.submodules.length > 0 && group.subGroups) {
              let hasAllowedSubmodules = false;
              
              group.subGroups.forEach(subGroup => {
                const subGroupName = subGroup.name.toLowerCase();
                const isSubmoduleAllowed = moduleConfig.submodules.some(module => 
                  subGroupName === module.toLowerCase().trim() || subGroupName.includes(module.toLowerCase())
                );

                if (isSubmoduleAllowed) {
                  this.selectedMenuIds.push(subGroup.id);
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.selected = true;
                  subGroup.hasAccess = true;
                  hasAllowedSubmodules = true;
                }
              });
              
              if (hasAllowedSubmodules) {
                this.selectedMenuIds.push(group.id);
                group.selected = true;
                group.hasAccess = true;
              }
            } 
            // For groups without submodules (like document)
            else if (!moduleConfig.submodules || moduleConfig.submodules.length === 0) {
              this.selectedMenuIds.push(group.id);
              group.selected = true;
              group.hasAccess = true;
              if (group.permissions) {
                group.permissions = {...moduleConfig.permissions};
              }
              
              if (group.subGroups) {
                group.subGroups.forEach(subGroup => {
                  this.selectedMenuIds.push(subGroup.id);
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.selected = true;
                  subGroup.hasAccess = true;
                });
              }
            }
          }
        });
      } else if (roleUpper.includes('MANAGER')) {
        // Manager specific permissions
        const managerModuleAccess: {[key: string]: {permissions: any, submodules?: string[]}} = {
          'Dashboard': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Organization': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Employee': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Leave': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Payroll': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Attendance': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Transfer': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Document': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Separation': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}},
          'Access Control': {permissions: {view: false, create: false, update: false, delete: false, export: false, approve: false}},
          'Training': {permissions: {view: true, create: true, update: false, delete: false, export: true, approve: true}}
        };

        this.selectedMenuIds = [];

        groups.forEach(group => {
          const groupName = group.name.toLowerCase();
          const matchedGroupKey = Object.keys(managerModuleAccess).find(key =>
            groupName === key.toLowerCase().trim() || groupName.includes(key.toLowerCase().trim())
          );

          if (matchedGroupKey) {
            const moduleConfig = managerModuleAccess[matchedGroupKey];

            if (group.permissions && (!group.subGroups || groupName.includes('access control'))) {
              group.permissions = {...moduleConfig.permissions};
              group.hasAccess = moduleConfig.permissions.view;
              group.selected = moduleConfig.permissions.view;
              if (group.selected) {
                this.selectedMenuIds.push(group.id);
              }
            }

            if (group.subGroups) {
              group.subGroups.forEach(subGroup => {
                if (groupName.includes('access control')) {
                  subGroup.permissions = {view: false, create: false, update: false, delete: false, export: false, approve: false};
                  subGroup.selected = false;
                  subGroup.hasAccess = false;
                } else {
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.hasAccess = moduleConfig.permissions.view;
                  subGroup.selected = moduleConfig.permissions.view;
                  if (subGroup.selected) {
                    this.selectedMenuIds.push(subGroup.id);
                  }
                }
              });
              
              if (!groupName.includes('access control')) {
                group.hasAccess = true;
                group.selected = true;
                if (!this.selectedMenuIds.includes(group.id)) {
                  this.selectedMenuIds.push(group.id);
                }
              }
            }
          }
        });

        this.selectedMenuIds = [...new Set(this.selectedMenuIds)];
      }
      
      this.selectedMenuIds = [...new Set(this.selectedMenuIds)];
      this.permissionGroups.set([...groups]);
    }, 300);
  }

  getMenuName(menuId: string): string {
    for (const group of this.permissionGroups()) {
      if (group.id === menuId) {
        return group.name;
      }
      if (group.subGroups) {
        for (const subGroup of group.subGroups) {
          if (subGroup.id === menuId) {
            return subGroup.name;
          }
        }
      }
    }
    return 'Unknown Menu';
  }

  getSelectedMenusDisplay(): string {
    if (this.isMultiModuleSelection && this.selectedMenuIds.length > 0) {
      const menuNames = this.selectedMenuIds.map(id => this.getMenuName(id)).join(', ');
      const menuNameArray = menuNames.split(',');
      if (menuNameArray.length <= 3) {
        return menuNames;
      } else {
        return `${menuNameArray.slice(0, 3).join(',')} and ${menuNameArray.length - 3} more modules`;
      }
    } else if (this.selectedMenuId) {
      return this.getMenuName(this.selectedMenuId);
    }
    return 'No menu selected';
  }

  savePermissions() {
    if (!this.isEditMode || !this.userId) return;

    Swal.fire({
      title: 'Saving Permissions',
      text: 'Please wait while we save the permissions...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    this.menuPermissionService.getUserPermissions(this.userId, false).subscribe({
      next: (permissions) => {
        this.existingPermissions.clear();
        permissions.forEach(p => this.existingPermissions.set(p.menuId, p));
        this.executeSaveOperations();
      },
      error: () => {
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load current permissions',
          confirmButtonText: 'OK'
        });
      }
    });
  }

  private executeSaveOperations() {
    const groups = this.permissionGroups();
    const saveOperations: Observable<any>[] = [];
    
    groups.forEach(group => {
      if (group.subGroups && group.subGroups.length > 0) {
        group.subGroups.forEach(subGroup => {
          this.processPermissionSave(saveOperations, subGroup.id, subGroup.permissions, group.name);
        });
      } else if (group.permissions) {
        this.processPermissionSave(saveOperations, group.id, group.permissions, group.name);
      }
    });

    if (saveOperations.length === 0) {
      Swal.fire({
        icon: 'warning',
        title: 'No Permissions',
        text: 'No permissions to save',
        confirmButtonText: 'OK'
      });
      return;
    }

    this.executeSequentially(saveOperations, 0);
  }

  private executeSequentially(operations: Observable<any>[], index: number) {
    if (index >= operations.length) {
      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Permissions saved successfully',
        timer: 2000,
        showConfirmButton: false
      });
      
      this.loadUserPermissions().then(() => {
        this.isEditMode = false;
      });
      return;
    }

    operations[index].subscribe({
      next: () => {
        this.executeSequentially(operations, index + 1);
      },
      error: (error) => {
        console.error(`Error saving permission ${index + 1}:`, error);
        this.executeSequentially(operations, index + 1);
      }
    });
  }

  private processPermissionSave(saveOperations: any[], menuId: string, permissions: any, groupName?: string) {
    if (!this.userId || !this.currentUser) {
      return;
    }

    const actionNames: string[] = [];
    
    if (permissions.view) actionNames.push('view');
    if (permissions.create) actionNames.push('create');
    if (permissions.update) actionNames.push('update');
    if (permissions.delete) actionNames.push('delete');
    if (permissions.export) actionNames.push('export');
    if (permissions.approve) actionNames.push('approve');
    
    const existingPermission = this.existingPermissions.get(menuId);
    const normalize = (arr: string[] | undefined) =>
      (arr || []).map(a => a.toLowerCase()).sort();
    const newActionsNorm = normalize(actionNames);
    const oldActionsNorm = normalize(existingPermission?.actionNames);
    
    // Fix: Build permission data with proper structure
    const permissionData = {
      userId: this.userId,
      menuId: menuId,
      menuName: groupName || this.getMenuName(menuId),
      menuItem: null,
      actionNames: actionNames,
      permissionType: this.permissionType,
      grantedBy: this.currentUser.userId,
      grantedByUsername: this.currentUser.username,
      grantedDate: existingPermission ? existingPermission.grantedDate : new Date().toISOString(),
      expiryDate: this.formatDateTime(this.expiryDate, this.expiryTime),
      reason: 'Updated via RBAC interface',
      isActive: actionNames.length > 0 ? this.isActive : false, // Fix: Set isActive to false if no permissions
      createdBy: this.currentUser.userId,
      updatedBy: this.currentUser.userId
    };

    // Fix: Handle different scenarios properly
    if (existingPermission && existingPermission.permissionId) {
      // Permission exists - always use UPDATE (PUT)
      if (actionNames.length === 0) {
        // All actions unselected for an existing permission, hard delete
        saveOperations.push(
          this.menuPermissionService.deleteMenuPermissionHard(existingPermission.permissionId)
        );
      } else {
        const isUnchanged = newActionsNorm.length === oldActionsNorm.length &&
          newActionsNorm.every((v, i) => v === oldActionsNorm[i]);
        
        if (!isUnchanged) {
          saveOperations.push(
            this.menuPermissionService.updateMenuPermission(
              existingPermission.permissionId,
              permissionData
            )
          );
        }
      }
    } else if (actionNames.length > 0) {
      // No existing permission but has new permissions - CREATE (POST)
      console.log(`Creating new permission for menuId: ${menuId}`, {
        actionNames,
        userId: this.userId
      });
      
      saveOperations.push(
        this.menuPermissionService.createMenuPermission({
          ...permissionData,
          permissionType: 'GRANT'
        })
      );
    }
    
    // Fix: Don't create empty permissions for non-existing ones
  }
}