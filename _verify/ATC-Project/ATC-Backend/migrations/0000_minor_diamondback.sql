CREATE TABLE `agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`agent_type` text NOT NULL,
	`input` text NOT NULL,
	`output` text,
	`started_at` integer,
	`completed_at` integer,
	`duration_ms` integer,
	`status` text DEFAULT 'RUNNING' NOT NULL,
	`error` text,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `agent_runs_trip_id_idx` ON `agent_runs` (`trip_id`);--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_plan_id` text,
	`requested_at` integer,
	`responded_at` integer,
	`response` text,
	`responded_by` text,
	`expires_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `attendees` (
	`id` text PRIMARY KEY NOT NULL,
	`meeting_id` text,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text,
	`title` text,
	`is_executive` integer DEFAULT 0,
	`created_at` integer,
	FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_id` text,
	`actor_type` text,
	`before` text,
	`after` text,
	`created_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_log_trip_id_idx` ON `audit_log` (`trip_id`);--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text,
	`workflow_instance_id` text,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_id` text NOT NULL,
	`actor_role` text,
	`actor_type` text NOT NULL,
	`before_json` text,
	`after_json` text,
	`signature_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_logs_trip_id_idx` ON `audit_logs` (`trip_id`);--> statement-breakpoint
CREATE INDEX `audit_logs_wf_id_idx` ON `audit_logs` (`workflow_instance_id`);--> statement-breakpoint
CREATE TABLE `automated_decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`trip_id` text NOT NULL,
	`policy_id` text,
	`risk_classification` text NOT NULL,
	`selected_strategy` text NOT NULL,
	`action_type` text NOT NULL,
	`estimated_cost_usd` real DEFAULT 0 NOT NULL,
	`spending_limit_usd` real DEFAULT 250 NOT NULL,
	`within_authorization_limit` integer DEFAULT 1 NOT NULL,
	`requires_human_approval` integer DEFAULT 0 NOT NULL,
	`ai_confidence` real NOT NULL,
	`decision_payload_json` text NOT NULL,
	`explanation` text NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`policy_id`) REFERENCES `workflow_policies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auto_decisions_wf_idx` ON `automated_decisions` (`workflow_instance_id`);--> statement-breakpoint
CREATE TABLE `commitment_modifications` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`baseline_id` text NOT NULL,
	`commitment_id` text NOT NULL,
	`disruption_event_id` text NOT NULL,
	`previous_state_json` text NOT NULL,
	`new_state_json` text NOT NULL,
	`modification_type` text NOT NULL,
	`reason` text NOT NULL,
	`necessary` integer DEFAULT 1 NOT NULL,
	`unnecessary_change_detected` integer DEFAULT 0 NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`baseline_id`) REFERENCES `itinerary_baselines`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`commitment_id`) REFERENCES `itinerary_commitments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `commitment_mods_trip_idx` ON `commitment_modifications` (`trip_id`);--> statement-breakpoint
CREATE TABLE `constraint_validations` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_plan_id` text,
	`experiment_run_id` text,
	`system_name` text NOT NULL,
	`feasible` integer NOT NULL,
	`human_correction_required` integer DEFAULT 0 NOT NULL,
	`hard_violations_count` integer DEFAULT 0 NOT NULL,
	`soft_violations_count` integer DEFAULT 0 NOT NULL,
	`total_constraints_checked` integer NOT NULL,
	`cfs_contribution` integer NOT NULL,
	`violations_json` text NOT NULL,
	`checks_json` text NOT NULL,
	`evidence_json` text NOT NULL,
	`evaluated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cpr_evaluations` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`baseline_id` text NOT NULL,
	`experiment_run_id` text,
	`system_name` text NOT NULL,
	`disruption_count` integer DEFAULT 1 NOT NULL,
	`total_original_commitments` integer NOT NULL,
	`disrupted_commitments` integer NOT NULL,
	`total_unaffected_commitments` integer NOT NULL,
	`unaffected_retained` integer NOT NULL,
	`unnecessary_changes` integer NOT NULL,
	`cpr_percent` real NOT NULL,
	`comparison_diff_json` text NOT NULL,
	`evaluated_at` integer NOT NULL,
	FOREIGN KEY (`baseline_id`) REFERENCES `itinerary_baselines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `decision_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`sequence_number` integer NOT NULL,
	`decision_id` text,
	`timestamp` integer,
	`agent_inputs` text,
	`agent_outputs` text,
	`probability_estimates` text,
	`rationale` text,
	`approval_status` text DEFAULT 'PENDING' NOT NULL,
	`execution_status` text DEFAULT 'PENDING' NOT NULL,
	`verification_results` text,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_id`) REFERENCES `decisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `decision_ledger_trip_id_idx` ON `decision_ledger` (`trip_id`);--> statement-breakpoint
CREATE TABLE `decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`agent_run_ids` text NOT NULL,
	`action` text NOT NULL,
	`p_arrive_by_deadline` real,
	`meeting_weight` real,
	`delay_minutes` integer,
	`risk_multiplier` real,
	`p_make_next_leg` real,
	`rationale` text,
	`created_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `decisions_trip_id_idx` ON `decisions` (`trip_id`);--> statement-breakpoint
CREATE TABLE `emergency_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`traveller_id` text,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text,
	`relationship` text,
	`created_at` integer,
	FOREIGN KEY (`traveller_id`) REFERENCES `travellers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `evaluation_results` (
	`id` text PRIMARY KEY NOT NULL,
	`cycle_id` text NOT NULL,
	`trip_id` text,
	`workflow_instance_id` text,
	`model_version` text NOT NULL,
	`predicted_outcome_json` text NOT NULL,
	`actual_outcome_json` text NOT NULL,
	`arrival_accuracy` real NOT NULL,
	`connection_accuracy` real NOT NULL,
	`risk_accuracy` real NOT NULL,
	`brier_score` real NOT NULL,
	`calibration_error` real NOT NULL,
	`recommendation_accepted` integer,
	`recommendation_quality` real NOT NULL,
	`false_positive` integer DEFAULT 0 NOT NULL,
	`false_negative` integer DEFAULT 0 NOT NULL,
	`feedback_count` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`evaluated_at` integer NOT NULL,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `eval_results_cycle_idx` ON `evaluation_results` (`cycle_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`type` text NOT NULL,
	`data` text NOT NULL,
	`sequence_number` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`max_retries` integer DEFAULT 3 NOT NULL,
	`next_retry_at` integer,
	`last_error` text,
	`workflow_instance_id` text,
	`processed` integer DEFAULT 0,
	`processed_at` integer,
	`idempotency_key` text,
	`created_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_idempotency_key_unique` ON `events` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `events_trip_id_idx` ON `events` (`trip_id`);--> statement-breakpoint
CREATE INDEX `events_processed_idx` ON `events` (`processed`);--> statement-breakpoint
CREATE INDEX `events_status_idx` ON `events` (`status`);--> statement-breakpoint
CREATE TABLE `execution_records` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_plan_id` text,
	`automated_decision_id` text,
	`human_decision_id` text,
	`inventory_item_id` text,
	`idempotency_key` text NOT NULL,
	`mode` text NOT NULL,
	`action_type` text NOT NULL,
	`provider` text NOT NULL,
	`provider_ref` text,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`dry_run` integer DEFAULT 1 NOT NULL,
	`request_payload_json` text,
	`response_payload_json` text,
	`verification_payload_json` text,
	`latency_ms` integer DEFAULT 0 NOT NULL,
	`executed_by` text NOT NULL,
	`executed_at` integer,
	`verified_at` integer,
	`error` text,
	`created_at` integer,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`automated_decision_id`) REFERENCES `automated_decisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`human_decision_id`) REFERENCES `human_decisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`inventory_item_id`) REFERENCES `travel_inventory`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `execution_records_idempotency_key_unique` ON `execution_records` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `exec_records_wf_idx` ON `execution_records` (`workflow_instance_id`);--> statement-breakpoint
CREATE INDEX `exec_records_trip_idx` ON `execution_records` (`trip_id`);--> statement-breakpoint
CREATE TABLE `experiment_trial_results` (
	`id` text PRIMARY KEY NOT NULL,
	`experiment_id` text NOT NULL,
	`scenario_id` text NOT NULL,
	`trial_number` integer NOT NULL,
	`system_name` text NOT NULL,
	`seed` integer NOT NULL,
	`cpr_percent` real NOT NULL,
	`cfs_feasible` integer NOT NULL,
	`cfs_human_correction_required` integer NOT NULL,
	`plg_minutes` real,
	`plg_eligible` integer NOT NULL,
	`total_recovery_cost_usd` real NOT NULL,
	`nrcd_delta_usd` real NOT NULL,
	`cost_savings_pct` real,
	`latency_ms` integer NOT NULL,
	`prompt_used` text,
	`model_used` text,
	`input_snapshot_json` text NOT NULL,
	`output_itinerary_json` text NOT NULL,
	`violations_json` text NOT NULL,
	`cost_breakdown_json` text NOT NULL,
	`audit_checksum_sha256` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `research_experiments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`scenario_id`) REFERENCES `research_scenarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `exp_trial_results_exp_idx` ON `experiment_trial_results` (`experiment_id`);--> statement-breakpoint
CREATE INDEX `exp_trial_results_scen_idx` ON `experiment_trial_results` (`scenario_id`);--> statement-breakpoint
CREATE TABLE `flight_legs` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`flight_number` text NOT NULL,
	`airline` text,
	`departure_airport` text NOT NULL,
	`arrival_airport` text NOT NULL,
	`scheduled_departure` integer NOT NULL,
	`scheduled_arrival` integer NOT NULL,
	`actual_departure` integer,
	`actual_arrival` integer,
	`status` text DEFAULT 'SCHEDULED',
	`delay_minutes` integer DEFAULT 0,
	`delay_reason` text,
	`gate` text,
	`terminal` text,
	`equipment` text,
	`leg_order` integer NOT NULL,
	`is_connection` integer DEFAULT 0,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `flight_legs_trip_id_idx` ON `flight_legs` (`trip_id`);--> statement-breakpoint
CREATE TABLE `hotel_reservations` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`hotel_name` text NOT NULL,
	`address` text,
	`check_in` integer NOT NULL,
	`check_out` integer NOT NULL,
	`confirmation_number` text,
	`late_check_in_allowed` integer DEFAULT 0,
	`late_check_in_cutoff` integer,
	`room_type` text,
	`guest_name` text,
	`special_requests` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `hotel_reservations_trip_id_idx` ON `hotel_reservations` (`trip_id`);--> statement-breakpoint
CREATE TABLE `human_decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_plan_id` text,
	`decision_type` text NOT NULL,
	`actor_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`actor_role` text NOT NULL,
	`selected_option_json` text,
	`manual_recommendation_json` text,
	`changes_requested` text,
	`rationale` text NOT NULL,
	`approved_amount_usd` real DEFAULT 0,
	`nonce` text NOT NULL,
	`expires_at` integer NOT NULL,
	`signature_hash` text NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `human_decisions_nonce_unique` ON `human_decisions` (`nonce`);--> statement-breakpoint
CREATE INDEX `human_decisions_wf_idx` ON `human_decisions` (`workflow_instance_id`);--> statement-breakpoint
CREATE INDEX `human_decisions_trip_idx` ON `human_decisions` (`trip_id`);--> statement-breakpoint
CREATE TABLE `human_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_instance_id` text,
	`trip_id` text NOT NULL,
	`decision_id` text,
	`recovery_plan_id` text,
	`actor_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`actor_role` text NOT NULL,
	`feedback_type` text NOT NULL,
	`rating` integer,
	`ai_prediction_json` text,
	`human_correction_json` text,
	`rationale` text NOT NULL,
	`proposed_rule_json` text,
	`validation_status` text DEFAULT 'PENDING' NOT NULL,
	`validated_by` text,
	`validated_at` integer,
	`quality_score` real,
	`used_in_model_version` text,
	`created_at` integer,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_id`) REFERENCES `decisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `human_feedback_trip_idx` ON `human_feedback` (`trip_id`);--> statement-breakpoint
CREATE INDEX `human_feedback_status_idx` ON `human_feedback` (`validation_status`);--> statement-breakpoint
CREATE TABLE `inventory_history` (
	`id` text PRIMARY KEY NOT NULL,
	`inventory_id` text NOT NULL,
	`change_type` text NOT NULL,
	`previous_status` text,
	`new_status` text NOT NULL,
	`previous_price` real,
	`new_price` real,
	`reason` text,
	`actor_id` text,
	`created_at` integer,
	FOREIGN KEY (`inventory_id`) REFERENCES `travel_inventory`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `inventory_history_inv_idx` ON `inventory_history` (`inventory_id`);--> statement-breakpoint
CREATE TABLE `itinerary_baselines` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`commitments_json` text NOT NULL,
	`total_original_cost_usd` real DEFAULT 0 NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`checksum_sha256` text NOT NULL,
	`created_by` text NOT NULL,
	`frozen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `itinerary_baselines_trip_idx` ON `itinerary_baselines` (`trip_id`);--> statement-breakpoint
CREATE TABLE `itinerary_commitments` (
	`id` text PRIMARY KEY NOT NULL,
	`baseline_id` text NOT NULL,
	`trip_id` text NOT NULL,
	`commitment_type` text NOT NULL,
	`external_ref_id` text NOT NULL,
	`title` text NOT NULL,
	`start_at` integer NOT NULL,
	`end_at` integer NOT NULL,
	`location` text,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`disrupted` integer DEFAULT 0 NOT NULL,
	`unaffected` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'ORIGINAL' NOT NULL,
	`metadata_json` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`baseline_id`) REFERENCES `itinerary_baselines`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `itinerary_commitments_base_idx` ON `itinerary_commitments` (`baseline_id`);--> statement-breakpoint
CREATE INDEX `itinerary_commitments_trip_idx` ON `itinerary_commitments` (`trip_id`);--> statement-breakpoint
CREATE TABLE `meetings` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`location` text,
	`scheduled_start` integer NOT NULL,
	`scheduled_end` integer NOT NULL,
	`importance` text DEFAULT 'MEDIUM' NOT NULL,
	`flexibility` text DEFAULT 'SOMEWHAT_FLEXIBLE' NOT NULL,
	`tags` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `meetings_trip_id_idx` ON `meetings` (`trip_id`);--> statement-breakpoint
CREATE TABLE `model_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`version` text NOT NULL,
	`model_type` text NOT NULL,
	`status` text DEFAULT 'CANDIDATE' NOT NULL,
	`training_samples` integer DEFAULT 0 NOT NULL,
	`validated_feedback_ids_json` text,
	`metrics_json` text NOT NULL,
	`policy_snapshot_json` text,
	`approved_by` text,
	`promoted_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `model_versions_version_unique` ON `model_versions` (`version`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`type` text NOT NULL,
	`channel` text NOT NULL,
	`recipient` text NOT NULL,
	`subject` text,
	`body` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`sent_at` integer,
	`response` text,
	`responded_at` integer,
	`created_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `nrcd_evaluations` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_event_id` text NOT NULL,
	`experiment_run_id` text,
	`atc_total_cost_usd` real NOT NULL,
	`reactive_manual_cost_usd` real NOT NULL,
	`single_prompt_cost_usd` real,
	`rule_based_cost_usd` real,
	`net_recovery_cost_delta_usd` real NOT NULL,
	`cost_savings_pct` real,
	`has_missing_cost_data` integer DEFAULT 0 NOT NULL,
	`breakdown_json` text NOT NULL,
	`evaluated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `password_reset_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `password_reset_tokens_token_hash_unique` ON `password_reset_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `prt_user_id_idx` ON `password_reset_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `proactive_inventory_timelines` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`experiment_run_id` text,
	`system_name` text NOT NULL,
	`scenario_type` text NOT NULL,
	`eligible_for_plg` integer NOT NULL,
	`ineligible_reason` text,
	`early_warning_signal_at` integer,
	`ai_detected_at` integer,
	`inventory_searched_at` integer,
	`availability_verified_at` integer,
	`inventory_hold_at` integer,
	`inventory_confirmed_at` integer,
	`official_disruption_at` integer NOT NULL,
	`revalidated_before_exec_at` integer,
	`provider_confirmation_ref` text,
	`hold_state` text NOT NULL,
	`plg_minutes` real,
	`reactive_baseline_minutes` real DEFAULT 0 NOT NULL,
	`timeline_events_json` text NOT NULL,
	`is_test_scenario` integer DEFAULT 1 NOT NULL,
	`recorded_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `productivity_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`workflow_instance_id` text,
	`trip_id` text,
	`mode` text NOT NULL,
	`baseline_source` text NOT NULL,
	`baseline_period` text NOT NULL,
	`baseline_processing_ms` real NOT NULL,
	`automated_processing_ms` real NOT NULL,
	`time_saved_ms` real NOT NULL,
	`baseline_lead_time_ms` real NOT NULL,
	`actual_lead_time_ms` real NOT NULL,
	`lead_time_reduction_pct` real NOT NULL,
	`baseline_output_units` real NOT NULL,
	`automated_output_units` real NOT NULL,
	`productivity_improvement_pct` real NOT NULL,
	`tasks_reduced` integer DEFAULT 0 NOT NULL,
	`manual_tasks_before` integer DEFAULT 6 NOT NULL,
	`automated_tasks_completed` integer DEFAULT 0 NOT NULL,
	`human_interventions` integer DEFAULT 0 NOT NULL,
	`eligible_workflows` integer DEFAULT 1 NOT NULL,
	`auto_completed_workflows` integer DEFAULT 0 NOT NULL,
	`automation_rate_pct` real DEFAULT 0 NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `prod_metrics_wf_idx` ON `productivity_metrics` (`workflow_instance_id`);--> statement-breakpoint
CREATE TABLE `recovery_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`recovery_plan_id` text,
	`type` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`executed_at` integer,
	`result` text,
	`created_at` integer,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recovery_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`recovery_event_id` text NOT NULL,
	`experiment_run_id` text,
	`system_name` text NOT NULL,
	`category` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`normalized_usd` real NOT NULL,
	`exchange_rate_to_usd` real NOT NULL,
	`cost_type` text NOT NULL,
	`provider_ref` text,
	`idempotency_key` text NOT NULL,
	`description` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recovery_expenses_idempotency_key_unique` ON `recovery_expenses` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `recovery_expenses_trip_idx` ON `recovery_expenses` (`trip_id`);--> statement-breakpoint
CREATE INDEX `recovery_expenses_evt_idx` ON `recovery_expenses` (`recovery_event_id`);--> statement-breakpoint
CREATE TABLE `recovery_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`decision_id` text,
	`options` text NOT NULL,
	`selected_option` text,
	`status` text DEFAULT 'PROPOSED' NOT NULL,
	`created_at` integer,
	`approved_at` integer,
	`approved_by` text,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_id`) REFERENCES `decisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recovery_plans_trip_id_idx` ON `recovery_plans` (`trip_id`);--> statement-breakpoint
CREATE TABLE `research_datasets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`version` text NOT NULL,
	`split` text NOT NULL,
	`scenarios_json` text NOT NULL,
	`checksum_sha256` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `research_experiments` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`dataset_id` text NOT NULL,
	`dataset_version` text NOT NULL,
	`dataset_split` text NOT NULL,
	`trials_per_scenario` integer DEFAULT 3 NOT NULL,
	`model_version` text NOT NULL,
	`prompt_template` text NOT NULL,
	`rule_version` text NOT NULL,
	`agent_config_json` text NOT NULL,
	`inventory_snapshot_hash` text NOT NULL,
	`summary_json` text,
	`status` text DEFAULT 'CREATED' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`dataset_id`) REFERENCES `research_datasets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `research_scenarios` (
	`id` text PRIMARY KEY NOT NULL,
	`dataset_id` text NOT NULL,
	`dataset_split` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`initial_itinerary_json` text NOT NULL,
	`disruptions_json` text NOT NULL,
	`constraints_json` text NOT NULL,
	`inventory_snapshot_json` text NOT NULL,
	`cost_assumptions_json` text NOT NULL,
	`early_warning_signal_json` text,
	`official_disruption_at` integer NOT NULL,
	`reactive_manual_cost_usd` real NOT NULL,
	`reactive_lead_time_minutes` real DEFAULT 0 NOT NULL,
	`is_reproducible_test` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`dataset_id`) REFERENCES `research_datasets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `security_events` (
	`id` text PRIMARY KEY NOT NULL,
	`event_type` text NOT NULL,
	`severity` text NOT NULL,
	`actor_id` text,
	`actor_role` text,
	`ip_address` text,
	`endpoint` text NOT NULL,
	`resource_id` text,
	`blocked` integer DEFAULT 1 NOT NULL,
	`details_json` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sec_events_type_idx` ON `security_events` (`event_type`);--> statement-breakpoint
CREATE INDEX `sec_events_created_idx` ON `security_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`remember_me` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_unique` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `system_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`window_label` text NOT NULL,
	`category` text NOT NULL,
	`metric_name` text NOT NULL,
	`metric_value` real NOT NULL,
	`unit` text NOT NULL,
	`metadata_json` text,
	`recorded_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tool_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_run_id` text,
	`tool_name` text NOT NULL,
	`input` text,
	`output` text,
	`started_at` integer,
	`completed_at` integer,
	`duration_ms` integer,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`error` text,
	FOREIGN KEY (`agent_run_id`) REFERENCES `agent_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `transportation` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`type` text NOT NULL,
	`pickup_location` text NOT NULL,
	`dropoff_location` text NOT NULL,
	`scheduled_pickup` integer NOT NULL,
	`provider` text,
	`status` text DEFAULT 'CONFIRMED',
	`ride_id` text,
	`driver_name` text,
	`vehicle_model` text,
	`eta` integer,
	`estimated_fare` real,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transportation_trip_id_idx` ON `transportation` (`trip_id`);--> statement-breakpoint
CREATE TABLE `travel_inventory` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text,
	`category` text NOT NULL,
	`provider` text NOT NULL,
	`provider_ref` text NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`origin` text,
	`destination` text,
	`departure_at` integer,
	`arrival_at` integer,
	`availability_status` text DEFAULT 'AVAILABLE' NOT NULL,
	`available_units` integer DEFAULT 1 NOT NULL,
	`price` real NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`booking_restrictions_json` text,
	`cancellation_policy` text,
	`hold_expires_at` integer,
	`last_verified_at` integer NOT NULL,
	`is_test_inventory` integer DEFAULT 1 NOT NULL,
	`metadata_json` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `travel_inventory_cat_idx` ON `travel_inventory` (`category`);--> statement-breakpoint
CREATE INDEX `travel_inventory_status_idx` ON `travel_inventory` (`availability_status`);--> statement-breakpoint
CREATE TABLE `travellers` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`preferences` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `trips` (
	`id` text PRIMARY KEY NOT NULL,
	`traveller_id` text NOT NULL,
	`status` text DEFAULT 'REGISTERED' NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`start_date` integer,
	`end_date` integer,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`traveller_id`) REFERENCES `travellers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text,
	`first_name` text,
	`last_name` text,
	`role` text DEFAULT 'TRAVELLER',
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `verification_results` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`decision_ledger_id` text,
	`verifier_type` text NOT NULL,
	`passed` integer NOT NULL,
	`details` text,
	`created_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_ledger_id`) REFERENCES `decision_ledger`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `workflow_instances` (
	`id` text PRIMARY KEY NOT NULL,
	`trip_id` text NOT NULL,
	`event_id` text,
	`decision_id` text,
	`recovery_plan_id` text,
	`policy_id` text,
	`mode` text NOT NULL,
	`routing_decision` text NOT NULL,
	`status` text DEFAULT 'DETECTED' NOT NULL,
	`disruption_severity` text DEFAULT 'MEDIUM' NOT NULL,
	`financial_impact_usd` real DEFAULT 0 NOT NULL,
	`recovery_cost_usd` real DEFAULT 0 NOT NULL,
	`ai_confidence` real DEFAULT 0.8 NOT NULL,
	`connection_probability` real,
	`time_remaining_min` integer,
	`inventory_available` integer DEFAULT 1 NOT NULL,
	`detected_at` integer NOT NULL,
	`recommended_at` integer,
	`decided_at` integer,
	`executed_at` integer,
	`verified_at` integer,
	`completed_at` integer,
	`baseline_processing_ms` integer DEFAULT 1800000 NOT NULL,
	`actual_processing_ms` integer,
	`explanation` text,
	`trace_json` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decision_id`) REFERENCES `decisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recovery_plan_id`) REFERENCES `recovery_plans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`policy_id`) REFERENCES `workflow_policies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `wf_instances_trip_id_idx` ON `workflow_instances` (`trip_id`);--> statement-breakpoint
CREATE INDEX `wf_instances_status_idx` ON `workflow_instances` (`status`);--> statement-breakpoint
CREATE TABLE `workflow_modes` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`previous_mode` text,
	`changed_by` text NOT NULL,
	`changed_by_role` text NOT NULL,
	`reason` text NOT NULL,
	`changed_at` integer NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `workflow_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`severity_threshold` text DEFAULT 'MEDIUM' NOT NULL,
	`max_financial_impact_usd` real DEFAULT 250 NOT NULL,
	`spending_limit_usd` real DEFAULT 250 NOT NULL,
	`min_connection_probability` real DEFAULT 0.65 NOT NULL,
	`min_time_remaining_min` integer DEFAULT 120 NOT NULL,
	`min_ai_confidence` real DEFAULT 0.75 NOT NULL,
	`min_inventory_availability` integer DEFAULT 1 NOT NULL,
	`require_human_for_paid` integer DEFAULT 1 NOT NULL,
	`default_route` text DEFAULT 'HUMAN_APPROVAL' NOT NULL,
	`priority` integer DEFAULT 10 NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`rules_json` text,
	`created_by` text,
	`created_at` integer,
	`updated_at` integer
);
