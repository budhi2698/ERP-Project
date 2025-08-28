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
  selectedSubGroups?: string[]; // Track selected subgroups for master actions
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
  selected?: boolean; // Add selection state
  permissions: {
    view: boolean;
    create: boolean;
    update: boolean;
    delete: boolean;
    export: boolean;
    approve?: boolean;
  };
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
  loading = signal(true);
  error = signal<string | null>(null);
  userId: string | null = null;
  selectedMenuId: string | null = null;
  selectedMenuIds: string[] = []; // Track multiple selected menus for new users
  isMultiModuleSelection = false; // Flag to indicate multi-module mode
  
  // Master actions state
  masterActions = {
    view: false,
    create: false,
    update: false,
    delete: false,
    export: false,
    approve: false
  };
  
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

  // Track existing permissions for each menu item
  private existingPermissions = new Map<string, any>();

  // Handle group click to toggle expansion
  handleGroupClick(group: PermissionGroup) {
    if (this.isEditMode) {
      // In edit mode, just toggle the expanded state
      group.expanded = !group.expanded;
    } else {
      // In view mode, only expand if the group has permissions
      if (this.hasGroupPermissions(group)) {
        group.expanded = !group.expanded;
      }
    }
  }

  ngOnInit() {
    this.currentUser = this.authService.currentUserValue;
    this.route.queryParams.subscribe(params => {
      this.userId = params['userId'];
      this.selectedMenuId = params['menuId'];
      
      if (this.userId) {
        // First load user permissions, then fetch role information
        this.loadUserPermissions().then(() => {
          if (this.isNewUser) {
            this.fetchAssignedRoleForNewUser(); // Call the new method for new users
          }
          
        });
      } else {
        this.loadMenuHierarchy();
      }
    });
  }

  // Check if a group has any permissions (for styling)
  hasGroupPermissions(group: PermissionGroup): boolean {
    // Check direct permissions
    if (group.permissions) {
      return Object.values(group.permissions).some(permission => permission === true);
    }
    
    // Check subgroup permissions
    if (group.subGroups) {
      return group.subGroups.some(subGroup => 
        Object.values(subGroup.permissions).some(permission => permission === true)
      );
    }
    
    return false;
  }

  // Check if a subgroup has any permissions
  hasSubGroupPermissions(subGroup: PermissionSubGroup): boolean {
    return Object.values(subGroup.permissions).some(permission => permission === true);
  }

  // New method to fetch user's assigned role for new users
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
              // Removed applyDefaultPermissions here; it will be called when edit mode is toggled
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
    // Convert both the stored action names and the check to lowercase for case-insensitive comparison
    return permissions.some(p => 
      p.actionNames.some((a: string) => 
        a.toLowerCase() === action.toLowerCase()
      )
    );
  }

  // Toggle subgroup selection
  toggleSubGroupSelection(groupId: string, subGroupId: string) {
    const groups = this.permissionGroups();
    const group = groups.find(g => g.id === groupId);
    
    if (group && group.subGroups) {
      const subGroup = group.subGroups.find(sg => sg.id === subGroupId);
      if (subGroup) {
        subGroup.selected = !subGroup.selected;
        
        // If this is the only selected submodule, update master actions to match its permissions
        const selectedSubGroups = this.getSelectedSubGroups(groupId);
        if (selectedSubGroups.length === 1 && subGroup.selected) {
          this.masterActions = {
            view: subGroup.permissions.view || false,
            create: subGroup.permissions.create || false,
            update: subGroup.permissions.update || false,
            delete: subGroup.permissions.delete || false,
            export: subGroup.permissions.export || false,
            approve: subGroup.permissions.approve || false
          };
        } else if (selectedSubGroups.length === 0) {
          // If no submodules are selected, reset master actions
          this.resetMasterActions();
        }
        
        this.permissionGroups.set([...groups]);
      }
    }
  }

  // Check if any subgroups are selected in a group
  hasSelectedSubGroups(groupId: string): boolean {
    const group = this.permissionGroups().find(g => g.id === groupId);
    return group?.subGroups?.some(sg => sg.selected) || false;
  }

  hasSubgroupWithApprove(group: PermissionGroup): boolean {
    return group.subGroups?.some(subGroup => subGroup.permissions?.approve !== undefined) || false;
  }

  // Get selected sub-groups for a group
  getSelectedSubGroups(groupId: string): any[] {
    const group = this.permissionGroups().find(g => g.id === groupId);
    if (!group || !group.subGroups) return [];
    return group.subGroups.filter(sg => sg.selected);
  }

  // Check if any permission is selected
  hasAnyPermission(permissions: any): boolean {
    if (!permissions) return false;
    return Object.keys(permissions).some(key => 
      key !== 'approve' && permissions[key] === true
    );
  }

  // Check if all selected submodules have the same permission value
  selectedSubGroupsHaveSamePermission(groupId: string, permissionKey: string): boolean | null {
    const selected = this.getSelectedSubGroups(groupId);
    if (selected.length === 0) return null;
    
    const firstValue = selected[0].permissions[permissionKey];
    return selected.every(sg => sg.permissions[permissionKey] === firstValue);
  }

  // Apply master actions to selected subgroups
  applyMasterActions(groupId: string) {
    if (!this.isEditMode) return;
    
    const selectedSubGroups = this.getSelectedSubGroups(groupId);
    if (selectedSubGroups.length === 0) {
      Swal.fire('Warning', 'Please select at least one submodule to apply permissions', 'warning');
      return;
    }

    const groups = this.permissionGroups();
    const groupIndex = groups.findIndex(g => g.id === groupId);
    
    if (groupIndex !== -1) {
      const group = {...groups[groupIndex]};
      
      if (group.subGroups) {
        group.subGroups = group.subGroups.map(subGroup => {
          if (subGroup.selected) {
            return {
              ...subGroup,
              permissions: {
                ...subGroup.permissions, // Keep existing permissions
                view: this.masterActions.view,
                create: this.masterActions.create,
                update: this.masterActions.update,
                delete: this.masterActions.delete,
                export: this.masterActions.export,
                approve: subGroup.permissions.approve !== undefined ? this.masterActions.approve : subGroup.permissions.approve
              }
            };
          }
          return subGroup;
        });
      }
      
      groups[groupIndex] = group;
      this.permissionGroups.set([...groups]);
      
      // Reset master actions after applying
      this.resetMasterActions();
      
      Swal.fire({
        title: 'Success',
        text: `Permissions applied to ${selectedSubGroups.length} selected submodule(s)`,
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
    } else {
      Swal.fire('Error', 'Group not found', 'error');
    }
  }

  // Reset master actions
  resetMasterActions() {
    this.masterActions = {
      view: false,
      create: false,
      update: false,
      delete: false,
      export: false,
      approve: false
    };
  }

  // Select/Deselect all subgroups in a group
  toggleAllSubGroups(groupId: string, selectAll: boolean) {
    if (!this.isEditMode) return;
    
    const groups = this.permissionGroups();
    const groupIndex = groups.findIndex(g => g.id === groupId);
    
    if (groupIndex !== -1) {
      const group = {...groups[groupIndex]};
      
      if (group.subGroups) {
        group.subGroups = group.subGroups.map(subGroup => ({
          ...subGroup,
          selected: selectAll
        }));
        
        group.selectedSubGroups = selectAll 
          ? group.subGroups.map(sg => sg.id)
          : [];
      }
      
      groups[groupIndex] = group;
      this.permissionGroups.set([...groups]);
    }
  }

  // Check if all subgroups are selected
  areAllSubGroupsSelected(groupId: string): boolean {
    const group = this.permissionGroups().find(g => g.id === groupId);
    if (!group?.subGroups) return false;
    
    return group.subGroups.length > 0 && 
           group.subGroups.every(sg => sg.selected === true);
  }

  // Check if some but not all subgroups are selected
  areSomeSubGroupsSelected(groupId: string): boolean {
    const group = this.permissionGroups().find(g => g.id === groupId);
    if (!group?.subGroups) return false;
    
    const selectedCount = group.subGroups.filter(sg => sg.selected === true).length;
    return selectedCount > 0 && selectedCount < group.subGroups.length;
  }

  loadUserPermissions(): Promise<void> {
    return new Promise((resolve) => {
      this.loading.set(true);
      this.error.set(null);
      
      this.menuPermissionService.getUserPermissions(this.userId!, false).subscribe({
        next: (permissions) => {
          
          // Check if user has no permissions (new user)
          this.isNewUser = permissions.length === 0;
          
          // Set expiry date/time if available
          const selectedPermission = permissions.find(p => p.menuId === this.selectedMenuId);
          if (selectedPermission && selectedPermission.expiryDate) {
            const expiryDate = new Date(selectedPermission.expiryDate);
            this.expiryDate = expiryDate.toISOString().split('T')[0];
            this.expiryTime = `${this.padZero(expiryDate.getHours())}:${this.padZero(expiryDate.getMinutes())}`;
          }
          
          // Load the menu hierarchy and map the permissions
          this.menuHierarchyService.getMenuHierarchy().subscribe({
            next: (menuItems) => {
              // Transform the menu items to include the user's permissions
              const groups = this.transformMenuToPermissionGroups(menuItems, permissions);
              this.permissionGroups.set(groups);
              
              // Keep groups collapsed by default; user will expand manually via UI
              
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
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load menu hierarchy. Please try again later.');
        this.loading.set(false);
      }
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
              selectedSubGroups: existingGroup?.selectedSubGroups || [],
              subGroups: menu.children 
                ? menu.children
                    .filter(child => child.isActive)
                    .sort((a, b) => a.displayOrder - b.displayOrder)
                    .map(child => {
                      // Find existing subGroup if it exists
                      const existingSubGroup = existingGroup?.subGroups?.find(sg => sg.id === child.menuId);
                      
                      return {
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
                : undefined
            };
            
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
  
  private collectAllMenuIds(groups: PermissionGroup[]): string[] {
    const ids: string[] = [];
    
    const processGroup = (group: PermissionGroup) => {
      ids.push(group.id);
      if (group.subGroups) {
        group.subGroups.forEach(processGroup as any);
      }
    };
    
    groups.forEach(processGroup);
    return ids;
  }

  // Fixed findMenuById method
  private findMenuById(menuId: string): PermissionGroup | PermissionSubGroup | undefined {
    const findInGroups = (groups: PermissionGroup[]): PermissionGroup | PermissionSubGroup | undefined => {
      for (const group of groups) {
        if (group.id === menuId) return group;
        if (group.subGroups) {
          for (const subGroup of group.subGroups) {
            if (subGroup.id === menuId) return subGroup;
          }
        }
      }
      return undefined;
    };
    
    return findInGroups(this.permissionGroups());
  }

  private transformMenuToPermissionGroups(menuItems: any[], userPermissions: any[]): PermissionGroup[] {
    return menuItems
      .filter(menu => menu.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(menu => {
        // Find all permissions for this menu item
        const menuPermissions = userPermissions.filter(p => p.menuId === menu.menuId);
        
        const group: PermissionGroup = {
          id: menu.menuId,
          name: menu.menuName,
          expanded: false,
          icon: menu.menuIndication,
          selectedSubGroups: [],
          subGroups: menu.children 
            ? menu.children
                .filter(child => child.isActive)
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map(child => {
                  // Find all permissions for this child menu item
                  const childPerms = userPermissions.filter(p => p.menuId === child.menuId);
                  return {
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
        
        return group;
      })
      // In edit mode or when no user is selected, show all groups
      // In view mode, show all groups but they will be styled differently based on permissions
      .filter(group => {
        // Always show groups in edit mode or when setting up new user
        if (this.isEditMode || !this.userId) return true;
        
        // In view mode, show all groups regardless of permissions
        // The styling will handle the visual difference
        return true;
      }) as PermissionGroup[];
  }
  
 toggleEditMode() {
  this.isEditMode = !this.isEditMode;
  
  if (this.isEditMode) {
    // Store the current state before making changes
    this.originalPermissionGroups = JSON.parse(JSON.stringify(this.permissionGroups()));
    this.permissionChanges = [];
      
      // If new user, apply default permissions based on role
      if (this.isNewUser && this.userRole) {
        this.isMultiModuleSelection = true;
        this.applyDefaultPermissions(this.userRole.roleCode || this.userRole.roleName);
       } else {
    // Revert to original permissions
    this.permissionGroups.set(this.originalPermissionGroups);
    this.permissionChanges = [];
      }
      
      // Reset master actions when entering edit mode
      this.resetMasterActions();
    } else {
      // Revert to original permissions
      this.permissionGroups.set(this.originalPermissionGroups);
      this.selectedMenuIds = [];
      this.isMultiModuleSelection = false;
      this.expiryDate = null;
      this.expiryTime = '00:00';
      this.resetMasterActions();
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
            });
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

        // First, reset ALL permissions and clear selected menu IDs
        this.selectedMenuIds = [];
        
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
          
          // Reset ALL subGroups to false
          if (group.subGroups) {
            group.subGroups.forEach(subGroup => {
              subGroup.permissions = { 
                view: false, 
                create: false, 
                update: false, 
                delete: false, 
                export: false, 
                approve: false 
              };
              subGroup.selected = false;
            });
          }
        });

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
              
              // Handle modules with submodules
              group.subGroups.forEach(subGroup => {
                const subGroupName = subGroup.name.toLowerCase();
                const isSubmoduleAllowed = moduleConfig.submodules.some(module => 
                  subGroupName === module.toLowerCase().trim() || subGroupName.includes(module.toLowerCase())
                );

                if (isSubmoduleAllowed) {
                  this.selectedMenuIds.push(subGroup.id);
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.selected = true;
                  hasAllowedSubmodules = true;
                }
                // Non-allowed submodules keep false permissions
              });
              
              // Only add group to selected if it has allowed submodules
              if (hasAllowedSubmodules) {
                this.selectedMenuIds.push(group.id);
                group.selected = true;
              }
            } 
            // For groups without submodules (like document)
            else if (!moduleConfig.submodules || moduleConfig.submodules.length === 0) {
              this.selectedMenuIds.push(group.id);
              group.selected = true;
              if (group.permissions) {
                group.permissions = {...moduleConfig.permissions};
              }
              
              // Also update any subGroups if they exist
              if (group.subGroups) {
                group.subGroups.forEach(subGroup => {
                  this.selectedMenuIds.push(subGroup.id);
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.selected = true;
                });
              }
            }
          }
          // Groups not in employeeSubmoduleAccess remain with false permissions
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

        this.selectedMenuIds = []; // Reset selected menus

        groups.forEach(group => {
          const groupName = group.name.toLowerCase();
          const matchedGroupKey = Object.keys(managerModuleAccess).find(key =>
            groupName === key.toLowerCase().trim() || groupName.includes(key.toLowerCase().trim())
          );

          if (matchedGroupKey) {
            const moduleConfig = managerModuleAccess[matchedGroupKey];

            // Set permissions for the group itself (if it doesn't have submodules, or if it's 'Access Control')
            if (group.permissions && (!group.subGroups || groupName.includes('access control'))) {
              group.permissions = {...moduleConfig.permissions};
              group.selected = moduleConfig.permissions.view; // Select if view permission is true
              if (group.selected) {
                this.selectedMenuIds.push(group.id);
              }
            }

            // Handle submodules if they exist for the group
            if (group.subGroups) {
              group.subGroups.forEach(subGroup => {
                // For submodules, apply the same permissions as the parent module
                // Unless it's part of 'Access Control' which has no access
                if (groupName.includes('access control')) {
                  subGroup.permissions = {view: false, create: false, update: false, delete: false, export: false, approve: false};
                  subGroup.selected = false;
                } else {
                  subGroup.permissions = {...moduleConfig.permissions};
                  subGroup.selected = moduleConfig.permissions.view; // Select if view permission is true
                  if (subGroup.selected) {
                    this.selectedMenuIds.push(subGroup.id);
                  }
                }
              });
            }
          } else {
            // For modules not explicitly defined for manager, ensure all permissions are false
            if (group.permissions) {
              group.permissions = {view: false, create: false, update: false, delete: false, export: false, approve: false};
              group.selected = false;
            }
            if (group.subGroups) {
              group.subGroups.forEach(subGroup => {
                subGroup.permissions = {view: false, create: false, update: false, delete: false, export: false, approve: false};
                subGroup.selected = false;
              });
            }
          }
        });

        this.selectedMenuIds = [...new Set(this.selectedMenuIds)]; // Remove duplicates
      }
      
      // Remove duplicates
      this.selectedMenuIds = [...new Set(this.selectedMenuIds)];
      this.permissionGroups.set([...groups]);
    }, 300);
  }

  getMenuName(menuId: string): string {
    // First check in groups
    for (const group of this.permissionGroups()) {
      if (group.id === menuId) {
        return group.name;
      }
      // Then check in subGroups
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

  // Add this new method to get display text for selected menus
  getMenuNames(menuIds: string[]): string {
    return menuIds.map(id => this.getMenuName(id)).join(', ');
  }

  getSelectedMenusDisplay(): string {
    if (this.isMultiModuleSelection && this.selectedMenuIds.length > 0) {
      const menuNames = this.getMenuNames(this.selectedMenuIds);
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

  toggleGroup(groupId: string) {
    const groups = this.permissionGroups();
    const group = groups.find(g => g.id === groupId);
    if (group) {
      group.expanded = !group.expanded;
      this.permissionGroups.set([...groups]);
    }
  }

  areAllPermissionsChecked(permissions: any): boolean {
    return permissions.view && 
           permissions.create && 
           permissions.update && 
           permissions.delete && 
           permissions.export && 
           (permissions.approve !== undefined ? permissions.approve : true);
  }

  toggleAllPermissions(groupId: string, subGroupId: string | undefined, checked: boolean) {
    const groups = this.permissionGroups();
    const groupIndex = groups.findIndex(g => g.id === groupId);
    
    if (groupIndex !== -1) {
      const group = { ...groups[groupIndex] };
      
      if (subGroupId) {
        // Toggle permissions for a specific subgroup
        if (group.subGroups) {
          group.subGroups = group.subGroups.map(sg => 
            sg.id === subGroupId 
              ? {
                  ...sg,
                  permissions: {
                    view: checked,
                    create: checked,
                    update: checked,
                    delete: checked,
                    export: checked,
                    ...(sg.permissions.approve !== undefined && { approve: checked })
                  }
                }
              : sg
          );
        }
      } else {
        // Toggle permissions for all subgroups
        group.subGroups = group.subGroups?.map(sg => ({
          ...sg,
          permissions: {
            view: checked,
            create: checked,
            update: checked,
            delete: checked,
            export: checked,
            ...(sg.permissions.approve !== undefined && { approve: checked })
          }
        }));
      }
      
      groups[groupIndex] = group;
      this.permissionGroups.set([...groups]);
    }
  }

  // Get submodules with at least one permission
  getSubmodulesWithAccess(subGroups: PermissionSubGroup[]): PermissionSubGroup[] {
    if (!subGroups) return [];
    
    return subGroups.filter(subGroup => {
      const perms = subGroup.permissions;
      return perms.view || perms.create || perms.update || perms.delete || perms.export || perms.approve;
    });
  }

  // Load existing permissions when a module is selected
  onModuleSelected(moduleId: string) {
    console.log('Module selected:', moduleId);
    console.log('Current selected menu ID:', this.selectedMenuId);
    if (!this.userId) {
      console.warn('No user ID available');
      return;
    }
    this.menuPermissionService.getUserPermissions(this.userId, false).subscribe({
      next: (permissions) => {
        // Update the existing permissions cache
        this.existingPermissions.clear();
        permissions.forEach(p => this.existingPermissions.set(p.menuId, p));
        
        // Now proceed with saving
        this.executeSaveOperations();
      },
      error: (error) => {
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
    
    // Prepare and collect all save operations
    groups.forEach(group => {
      // Handle groups with submodules
      if (group.subGroups && group.subGroups.length > 0) {
        group.subGroups.forEach(subGroup => {
          this.processPermissionSave(saveOperations, subGroup.id, subGroup.permissions, group.name);
        });
      } 
      // Handle groups without submodules (like dashboard, document)
      else if (group.permissions) {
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

    // Execute all save operations sequentially to avoid race conditions
    this.executeSequentially(saveOperations, 0);
  }

  private executeSequentially(operations: Observable<any>[], index: number) {
    if (index >= operations.length) {
      // All operations completed
      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Permissions saved successfully',
        timer: 2000,
        showConfirmButton: false
      });
      
      // Refresh the permissions
      this.loadUserPermissions().then(() => {
        this.isEditMode = false;
      }).catch(error => {
        console.error('Error refreshing permissions:', error);
      });
      return;
    }

    operations[index].subscribe({
      next: () => {
        // Move to next operation
        this.executeSequentially(operations, index + 1);
      },
      error: (error) => {
        // Continue with next operation even if this one fails
        console.error(`Error saving permission ${index + 1}:`, error);
        this.executeSequentially(operations, index + 1);
      }
    });
  }

  // Process permission save for a single menu item (group or subGroup)
  private processPermissionSave(saveOperations: any[], menuId: string, permissions: any, groupName?: string) {
    if (!this.userId || !this.currentUser) {
      return;
    }

    const actionNames: string[] = [];
    
    // Map permissions to action names
    if (permissions.view) actionNames.push('view');
    if (permissions.create) actionNames.push('create');
    if (permissions.update) actionNames.push('update');
    if (permissions.delete) actionNames.push('delete');
    if (permissions.export) actionNames.push('export');
    if (permissions.approve) actionNames.push('approve');
    
    // Get existing permission for this menu from the refreshed cache
    const existingPermission = this.existingPermissions.get(menuId);
    // Normalize action arrays for comparison (case-insensitive, order-insensitive)
    const normalize = (arr: string[] | undefined) =>
      (arr || []).map(a => a.toLowerCase()).sort();
    const newActionsNorm = normalize(actionNames);
    const oldActionsNorm = normalize(existingPermission?.actionNames);
    
    // Prepare permission data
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
      isActive: this.isActive,
      createdBy: this.currentUser.userId,
      updatedBy: this.currentUser.userId
    };

    // If no actions are selected and no existing permission, skip
    if (actionNames.length === 0 && !existingPermission) {
      return;
    }
    
    // If actions are selected, create or update permission
    if (actionNames.length > 0) {
      if (existingPermission && existingPermission.permissionId) {
        // Skip update if action names are unchanged (do not send already added access)
        const isUnchanged = newActionsNorm.length === oldActionsNorm.length &&
          newActionsNorm.every((v, i) => v === oldActionsNorm[i]);
        if (isUnchanged) {
          return; // nothing changed for this menu, do not send to backend
        }
        // Update existing permission (changed)
        saveOperations.push(
          this.menuPermissionService.updateMenuPermission(
            existingPermission.permissionId,
            permissionData
          )
        );
      } else {
        // Create new permission (cache is now fresh, so if it's not there, it doesn't exist)
        saveOperations.push(
          this.menuPermissionService.createMenuPermission(permissionData)
        );
      }
    } else if (existingPermission && existingPermission.permissionId) {
      // No actions selected but permission exists - deactivate it
      saveOperations.push(
        this.menuPermissionService.updateMenuPermission(
          existingPermission.permissionId,
          { 
            ...permissionData,
            actionNames: [],
            isActive: false 
          }
        )
      );
    }
  }

  // Save permissions for the current role
  savePermissions() {
    if (!this.isEditMode || !this.userId) return;

    // Show loading indicator
    Swal.fire({
      title: 'Saving Permissions',
      text: 'Please wait while we save the permissions...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
    // Refresh existing permissions first, then execute filtered save operations
    this.menuPermissionService.getUserPermissions(this.userId, false).subscribe({
      next: (permissions) => {
        this.existingPermissions.clear();
        permissions.forEach(p => this.existingPermissions.set(p.menuId, p));
        // Build operations and save sequentially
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
}