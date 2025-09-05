import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { PayRollComponent } from './pay-roll.component';
import { PayRollRoutingModule } from './pay-roll-routing.module';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    PayRollRoutingModule,
    PayRollComponent  // Import the standalone component
  ]
})
export class PayRollModule { }
