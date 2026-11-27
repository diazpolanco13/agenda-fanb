import { relations } from "drizzle-orm";
import {
  accountTable,
  activityTable,
  agendaNtfySubscriptionTable,
  apikeyTable,
  assetTable,
  columnTable,
  commentTable,
  customFieldDefinitionTable,
  customFieldValueTable,
  discursoBorradorTable,
  ejeAccionTable,
  estadoAvanceUnidadTable,
  externalLinkTable,
  githubIntegrationTable,
  granUnidadTable,
  integrationTable,
  invitationTable,
  labelTable,
  militarPerfilTable,
  notificationTable,
  objetivoMinisterialTable,
  personaSigefanbTable,
  projectTable,
  pushSubscriptionTable,
  sessionTable,
  tareaUnidadTable,
  taskRelationTable,
  taskReminderSentTable,
  taskTable,
  teamMemberTable,
  teamTable,
  timeEntryTable,
  userNotificationPreferenceTable,
  userNotificationWorkspaceProjectTable,
  userNotificationWorkspaceRuleTable,
  userSavedFilterTable,
  userTable,
  userUiPreferenceTable,
  verificationTable,
  workflowRuleTable,
  workspaceRoleTable,
  workspaceTable,
  workspaceUserTable,
} from "./schema";

export const userTableRelations = relations(userTable, ({ many, one }) => ({
  sessions: many(sessionTable),
  accounts: many(accountTable),
  teamMembers: many(teamMemberTable),
  workspaceMemberships: many(workspaceUserTable),
  assignedTasks: many(taskTable, { relationName: "taskAssignee" }),
  createdTasks: many(taskTable, { relationName: "taskCreator" }),
  timeEntries: many(timeEntryTable),
  activities: many(activityTable),
  comments: many(commentTable),
  assets: many(assetTable),
  notifications: many(notificationTable),
  notificationPreference: one(userNotificationPreferenceTable),
  notificationWorkspaceRules: many(userNotificationWorkspaceRuleTable),
  savedFilters: many(userSavedFilterTable),
  uiPreference: one(userUiPreferenceTable),
  sentInvitations: many(invitationTable),
  apikeys: many(apikeyTable),
  militarPerfil: one(militarPerfilTable),
  personaSigefanb: one(personaSigefanbTable),
  ntfySubscription: one(agendaNtfySubscriptionTable),
  pushSubscriptions: many(pushSubscriptionTable),
}));

export const militarPerfilTableRelations = relations(
  militarPerfilTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [militarPerfilTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const personaSigefanbTableRelations = relations(
  personaSigefanbTable,
  ({ one, many }) => ({
    user: one(userTable, {
      fields: [personaSigefanbTable.userId],
      references: [userTable.id],
    }),
    tasks: many(taskTable),
  }),
);

export const sessionTableRelations = relations(sessionTable, ({ one }) => ({
  user: one(userTable, {
    fields: [sessionTable.userId],
    references: [userTable.id],
  }),
}));

export const accountTableRelations = relations(accountTable, ({ one }) => ({
  user: one(userTable, {
    fields: [accountTable.userId],
    references: [userTable.id],
  }),
}));

export const verificationTableRelations = relations(
  verificationTable,
  () => ({}),
);

export const workspaceTableRelations = relations(
  workspaceTable,
  ({ many }) => ({
    teams: many(teamTable),
    members: many(workspaceUserTable),
    projects: many(projectTable),
    assets: many(assetTable),
    invitations: many(invitationTable),
    notificationWorkspaceRules: many(userNotificationWorkspaceRuleTable),
    grandesUnidades: many(granUnidadTable),
    ejesAccion: many(ejeAccionTable),
    estadosAvanceUnidad: many(estadoAvanceUnidadTable),
    objetivosMinisteriales: many(objetivoMinisterialTable),
  }),
);

export const workspaceUserTableRelations = relations(
  workspaceUserTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [workspaceUserTable.workspaceId],
      references: [workspaceTable.id],
    }),
    user: one(userTable, {
      fields: [workspaceUserTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const projectTableRelations = relations(
  projectTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [projectTable.workspaceId],
      references: [workspaceTable.id],
    }),
    tasks: many(taskTable),
    assets: many(assetTable),
    columns: many(columnTable),
    workflowRules: many(workflowRuleTable),
    githubIntegration: many(githubIntegrationTable),
    integrations: many(integrationTable),
    notificationWorkspaceProjects: many(userNotificationWorkspaceProjectTable),
    objetivosMinisteriales: many(objetivoMinisterialTable),
  }),
);

export const columnTableRelations = relations(columnTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [columnTable.projectId],
    references: [projectTable.id],
  }),
  tasks: many(taskTable),
  workflowRules: many(workflowRuleTable),
}));

export const workflowRuleTableRelations = relations(
  workflowRuleTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [workflowRuleTable.projectId],
      references: [projectTable.id],
    }),
    column: one(columnTable, {
      fields: [workflowRuleTable.columnId],
      references: [columnTable.id],
    }),
  }),
);

export const taskTableRelations = relations(taskTable, ({ one, many }) => ({
  project: one(projectTable, {
    fields: [taskTable.projectId],
    references: [projectTable.id],
  }),
  assignee: one(userTable, {
    fields: [taskTable.userId],
    references: [userTable.id],
    relationName: "taskAssignee",
  }),
  responsablePersona: one(personaSigefanbTable, {
    fields: [taskTable.responsablePersonaId],
    references: [personaSigefanbTable.id],
  }),
  creator: one(userTable, {
    fields: [taskTable.createdBy],
    references: [userTable.id],
    relationName: "taskCreator",
  }),
  column: one(columnTable, {
    fields: [taskTable.columnId],
    references: [columnTable.id],
  }),
  eje: one(ejeAccionTable, {
    fields: [taskTable.ejeId],
    references: [ejeAccionTable.id],
  }),
  objetivo: one(objetivoMinisterialTable, {
    fields: [taskTable.objetivoId],
    references: [objetivoMinisterialTable.id],
  }),
  tareaUnidades: many(tareaUnidadTable),
  timeEntries: many(timeEntryTable),
  activities: many(activityTable),
  comments: many(commentTable),
  assets: many(assetTable),
  labels: many(labelTable),
  externalLinks: many(externalLinkTable),
  sourceRelations: many(taskRelationTable, { relationName: "sourceTask" }),
  targetRelations: many(taskRelationTable, { relationName: "targetTask" }),
  remindersSent: many(taskReminderSentTable),
  customFieldValues: many(customFieldValueTable),
}));

export const timeEntryTableRelations = relations(timeEntryTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [timeEntryTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [timeEntryTable.userId],
    references: [userTable.id],
  }),
}));

export const activityTableRelations = relations(activityTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [activityTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [activityTable.userId],
    references: [userTable.id],
  }),
}));

export const assetTableRelations = relations(assetTable, ({ one }) => ({
  workspace: one(workspaceTable, {
    fields: [assetTable.workspaceId],
    references: [workspaceTable.id],
  }),
  project: one(projectTable, {
    fields: [assetTable.projectId],
    references: [projectTable.id],
  }),
  task: one(taskTable, {
    fields: [assetTable.taskId],
    references: [taskTable.id],
  }),
  activity: one(activityTable, {
    fields: [assetTable.activityId],
    references: [activityTable.id],
  }),
  creator: one(userTable, {
    fields: [assetTable.createdBy],
    references: [userTable.id],
  }),
}));

export const labelTableRelations = relations(labelTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [labelTable.taskId],
    references: [taskTable.id],
  }),
}));

export const notificationTableRelations = relations(
  notificationTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [notificationTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const userNotificationPreferenceTableRelations = relations(
  userNotificationPreferenceTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [userNotificationPreferenceTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const userNotificationWorkspaceRuleTableRelations = relations(
  userNotificationWorkspaceRuleTable,
  ({ one, many }) => ({
    user: one(userTable, {
      fields: [userNotificationWorkspaceRuleTable.userId],
      references: [userTable.id],
    }),
    workspace: one(workspaceTable, {
      fields: [userNotificationWorkspaceRuleTable.workspaceId],
      references: [workspaceTable.id],
    }),
    selectedProjects: many(userNotificationWorkspaceProjectTable),
  }),
);

export const userNotificationWorkspaceProjectTableRelations = relations(
  userNotificationWorkspaceProjectTable,
  ({ one }) => ({
    workspaceRule: one(userNotificationWorkspaceRuleTable, {
      fields: [
        userNotificationWorkspaceProjectTable.workspaceId,
        userNotificationWorkspaceProjectTable.workspaceRuleId,
      ],
      references: [
        userNotificationWorkspaceRuleTable.workspaceId,
        userNotificationWorkspaceRuleTable.id,
      ],
    }),
    project: one(projectTable, {
      fields: [
        userNotificationWorkspaceProjectTable.workspaceId,
        userNotificationWorkspaceProjectTable.projectId,
      ],
      references: [projectTable.workspaceId, projectTable.id],
    }),
  }),
);

export const githubIntegrationTableRelations = relations(
  githubIntegrationTable,
  ({ one }) => ({
    project: one(projectTable, {
      fields: [githubIntegrationTable.projectId],
      references: [projectTable.id],
    }),
  }),
);

export const teamTableRelations = relations(teamTable, ({ one, many }) => ({
  workspace: one(workspaceTable, {
    fields: [teamTable.workspaceId],
    references: [workspaceTable.id],
  }),
  teamMembers: many(teamMemberTable),
}));

export const teamMemberTableRelations = relations(
  teamMemberTable,
  ({ one }) => ({
    team: one(teamTable, {
      fields: [teamMemberTable.teamId],
      references: [teamTable.id],
    }),
    user: one(userTable, {
      fields: [teamMemberTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const invitationTableRelations = relations(
  invitationTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [invitationTable.workspaceId],
      references: [workspaceTable.id],
    }),
    inviter: one(userTable, {
      fields: [invitationTable.inviterId],
      references: [userTable.id],
    }),
  }),
);

export const workspaceRoleTableRelations = relations(
  workspaceRoleTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [workspaceRoleTable.workspaceId],
      references: [workspaceTable.id],
    }),
  }),
);

export const apikeyTableRelations = relations(apikeyTable, ({ one }) => ({
  user: one(userTable, {
    fields: [apikeyTable.referenceId],
    references: [userTable.id],
  }),
}));

export const integrationTableRelations = relations(
  integrationTable,
  ({ one, many }) => ({
    project: one(projectTable, {
      fields: [integrationTable.projectId],
      references: [projectTable.id],
    }),
    externalLinks: many(externalLinkTable),
  }),
);

export const taskRelationTableRelations = relations(
  taskRelationTable,
  ({ one }) => ({
    sourceTask: one(taskTable, {
      fields: [taskRelationTable.sourceTaskId],
      references: [taskTable.id],
      relationName: "sourceTask",
    }),
    targetTask: one(taskTable, {
      fields: [taskRelationTable.targetTaskId],
      references: [taskTable.id],
      relationName: "targetTask",
    }),
  }),
);

export const externalLinkTableRelations = relations(
  externalLinkTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [externalLinkTable.taskId],
      references: [taskTable.id],
    }),
    integration: one(integrationTable, {
      fields: [externalLinkTable.integrationId],
      references: [integrationTable.id],
    }),
  }),
);

export const taskReminderSentTableRelations = relations(
  taskReminderSentTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [taskReminderSentTable.taskId],
      references: [taskTable.id],
    }),
  }),
);

export const commentTableRelations = relations(commentTable, ({ one }) => ({
  task: one(taskTable, {
    fields: [commentTable.taskId],
    references: [taskTable.id],
  }),
  user: one(userTable, {
    fields: [commentTable.userId],
    references: [userTable.id],
  }),
}));

export const customFieldDefinitionTableRelations = relations(
  customFieldDefinitionTable,
  ({ one, many }) => ({
    project: one(projectTable, {
      fields: [customFieldDefinitionTable.projectId],
      references: [projectTable.id],
    }),
    values: many(customFieldValueTable),
  }),
);

export const customFieldValueTableRelations = relations(
  customFieldValueTable,
  ({ one }) => ({
    field: one(customFieldDefinitionTable, {
      fields: [customFieldValueTable.fieldId],
      references: [customFieldDefinitionTable.id],
    }),
    task: one(taskTable, {
      fields: [customFieldValueTable.taskId],
      references: [taskTable.id],
    }),
  }),
);

export const discursoBorradorTableRelations = relations(
  discursoBorradorTable,
  ({ one }) => ({
    workspace: one(workspaceTable, {
      fields: [discursoBorradorTable.workspaceId],
      references: [workspaceTable.id],
    }),
    creator: one(userTable, {
      fields: [discursoBorradorTable.createdBy],
      references: [userTable.id],
    }),
  }),
);

export const userUiPreferenceTableRelations = relations(
  userUiPreferenceTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [userUiPreferenceTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const userSavedFilterTableRelations = relations(
  userSavedFilterTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [userSavedFilterTable.userId],
      references: [userTable.id],
    }),
    workspace: one(workspaceTable, {
      fields: [userSavedFilterTable.workspaceId],
      references: [workspaceTable.id],
    }),
  }),
);

export const agendaNtfySubscriptionTableRelations = relations(
  agendaNtfySubscriptionTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [agendaNtfySubscriptionTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const pushSubscriptionTableRelations = relations(
  pushSubscriptionTable,
  ({ one }) => ({
    user: one(userTable, {
      fields: [pushSubscriptionTable.userId],
      references: [userTable.id],
    }),
  }),
);

export const granUnidadTableRelations = relations(
  granUnidadTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [granUnidadTable.workspaceId],
      references: [workspaceTable.id],
    }),
    tareaUnidades: many(tareaUnidadTable),
  }),
);

export const ejeAccionTableRelations = relations(
  ejeAccionTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [ejeAccionTable.workspaceId],
      references: [workspaceTable.id],
    }),
    objetivos: many(objetivoMinisterialTable),
    tasks: many(taskTable),
  }),
);

export const estadoAvanceUnidadTableRelations = relations(
  estadoAvanceUnidadTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [estadoAvanceUnidadTable.workspaceId],
      references: [workspaceTable.id],
    }),
    tareaUnidades: many(tareaUnidadTable),
  }),
);

export const objetivoMinisterialTableRelations = relations(
  objetivoMinisterialTable,
  ({ one, many }) => ({
    workspace: one(workspaceTable, {
      fields: [objetivoMinisterialTable.workspaceId],
      references: [workspaceTable.id],
    }),
    project: one(projectTable, {
      fields: [objetivoMinisterialTable.projectId],
      references: [projectTable.id],
    }),
    eje: one(ejeAccionTable, {
      fields: [objetivoMinisterialTable.ejeId],
      references: [ejeAccionTable.id],
    }),
    tasks: many(taskTable),
  }),
);

export const tareaUnidadTableRelations = relations(
  tareaUnidadTable,
  ({ one }) => ({
    task: one(taskTable, {
      fields: [tareaUnidadTable.taskId],
      references: [taskTable.id],
    }),
    granUnidad: one(granUnidadTable, {
      fields: [tareaUnidadTable.granUnidadId],
      references: [granUnidadTable.id],
    }),
    estadoAvance: one(estadoAvanceUnidadTable, {
      fields: [tareaUnidadTable.estadoId],
      references: [estadoAvanceUnidadTable.id],
    }),
    actualizadoPorUser: one(userTable, {
      fields: [tareaUnidadTable.actualizadoPor],
      references: [userTable.id],
    }),
  }),
);
