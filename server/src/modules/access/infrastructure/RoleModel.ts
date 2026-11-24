import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const rolePermissionSchema = new Schema(
  {
    permissionKey: { type: String, required: true },
    scope: {
      type: String,
      enum: ['organization', 'location', 'assigned', 'own'],
      required: true,
    },
  },
  { _id: false },
);

const roleSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    key: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
    isSystem: { type: Boolean, default: false },
    isLocked: { type: Boolean, default: false },
    systemKey: {
      type: String,
      enum: [
        'owner',
        'admin',
        'estimator',
        'project_manager',
        'site_supervisor',
        'field_staff',
        'finance',
        'designer',
        'design_manager',
        'architect',
      ],
    },
    permissions: { type: [rolePermissionSchema], default: [] },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

roleSchema.index({ organizationId: 1, key: 1 }, { unique: true });
roleSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export type RoleDocument = InferSchemaType<typeof roleSchema> & { _id: Types.ObjectId };

export const RoleModel = model('Role', roleSchema);
