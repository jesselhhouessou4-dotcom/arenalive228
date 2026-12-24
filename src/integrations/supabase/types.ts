export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_permissions: {
        Row: {
          can_grant_admin: boolean
          can_manage_events: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_grant_admin?: boolean
          can_manage_events?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          can_grant_admin?: boolean
          can_manage_events?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cm_live: {
        Row: {
          id: number
          rev: number
          round_id: string | null
          session_id: string | null
          step: string
          updated_at: string
          votes_done: number
          votes_expected: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          rev?: number
          round_id?: string | null
          session_id?: string | null
          step?: string
          updated_at?: string
          votes_done?: number
          votes_expected?: number
        }
        Update: {
          id?: number
          rev?: number
          round_id?: string | null
          session_id?: string | null
          step?: string
          updated_at?: string
          votes_done?: number
          votes_expected?: number
        }
        Relationships: []
      }
      cm_players: {
        Row: {
          id: string
          joined_at: string
          last_seen: string
          pseudo: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          last_seen?: string
          pseudo: string
          token_hash: string
        }
        Update: {
          id?: string
          joined_at?: string
          last_seen?: string
          pseudo?: string
          token_hash?: string
        }
        Relationships: []
      }
      cm_questions: {
        Row: {
          created_at: string
          id: string
          image_a_url: string | null
          image_b_url: string | null
          image_url: string | null
          option_a: string
          option_b: string
          sort_order: number
          tag: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_a_url?: string | null
          image_b_url?: string | null
          image_url?: string | null
          option_a: string
          option_b: string
          sort_order?: number
          tag?: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          image_a_url?: string | null
          image_b_url?: string | null
          image_url?: string | null
          option_a?: string
          option_b?: string
          sort_order?: number
          tag?: string
          title?: string
        }
        Relationships: []
      }
      cm_rounds: {
        Row: {
          closed_at: string | null
          created_at: string
          id: string
          image_a_url: string | null
          image_b_url: string | null
          image_url: string | null
          majority1: string | null
          option_a: string
          option_b: string
          outcome: string | null
          question_id: string | null
          round_no: number
          session_id: string
          tag: string
          title: string
          v1_a: number | null
          v1_b: number | null
          v2_a: number | null
          v2_b: number | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          id?: string
          image_a_url?: string | null
          image_b_url?: string | null
          image_url?: string | null
          majority1?: string | null
          option_a: string
          option_b: string
          outcome?: string | null
          question_id?: string | null
          round_no: number
          session_id: string
          tag: string
          title: string
          v1_a?: number | null
          v1_b?: number | null
          v2_a?: number | null
          v2_b?: number | null
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          id?: string
          image_a_url?: string | null
          image_b_url?: string | null
          image_url?: string | null
          majority1?: string | null
          option_a?: string
          option_b?: string
          outcome?: string | null
          question_id?: string | null
          round_no?: number
          session_id?: string
          tag?: string
          title?: string
          v1_a?: number | null
          v1_b?: number | null
          v2_a?: number | null
          v2_b?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cm_rounds_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "cm_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cm_rounds_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cm_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cm_sessions: {
        Row: {
          archived_at: string | null
          auto_next_at: string | null
          auto_step: string | null
          created_at: string
          current_round_id: string | null
          debate_ends_at: string | null
          excluded_ids: string[]
          id: string
          order_ids: string[]
          status: string
          step: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          auto_next_at?: string | null
          auto_step?: string | null
          created_at?: string
          current_round_id?: string | null
          debate_ends_at?: string | null
          excluded_ids?: string[]
          id?: string
          order_ids?: string[]
          status?: string
          step?: string
        }
        Update: {
          archived_at?: string | null
          auto_next_at?: string | null
          auto_step?: string | null
          created_at?: string
          current_round_id?: string | null
          debate_ends_at?: string | null
          excluded_ids?: string[]
          id?: string
          order_ids?: string[]
          status?: string
          step?: string
        }
        Relationships: [
          {
            foreignKeyName: "cm_sessions_round_fk"
            columns: ["current_round_id"]
            isOneToOne: false
            referencedRelation: "cm_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      cm_settings: {
        Row: {
          adult_enabled: boolean
          auto_mode: boolean
          auto_reveal_seconds: number
          auto_verdict_seconds: number
          auto_vote_seconds: number
          debate_seconds: number
          id: number
          join_code: string
        }
        ComputedFields: never
        Insert: {
          adult_enabled?: boolean
          auto_mode?: boolean
          auto_reveal_seconds?: number
          auto_verdict_seconds?: number
          auto_vote_seconds?: number
          debate_seconds?: number
          id?: number
          join_code?: string
        }
        Update: {
          adult_enabled?: boolean
          auto_mode?: boolean
          auto_reveal_seconds?: number
          auto_verdict_seconds?: number
          auto_vote_seconds?: number
          debate_seconds?: number
          id?: number
          join_code?: string
        }
        Relationships: []
      }
      cm_votes: {
        Row: {
          choice: string
          id: string
          phase: number
          player_id: string
          round_id: string
          voted_at: string
        }
        ComputedFields: never
        Insert: {
          choice: string
          id?: string
          phase: number
          player_id: string
          round_id: string
          voted_at?: string
        }
        Update: {
          choice?: string
          id?: string
          phase?: number
          player_id?: string
          round_id?: string
          voted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cm_votes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "cm_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cm_votes_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "cm_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          color_background: string
          color_primary: string
          color_secondary: string
          created_at: string
          created_by: string | null
          description: string
          ends_at: string | null
          external_path: string | null
          id: string
          kind: string
          location: string | null
          logo_url: string | null
          max_participants: number | null
          registration_enabled: boolean
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_background?: string
          color_primary?: string
          color_secondary?: string
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          external_path?: string | null
          id?: string
          kind?: string
          location?: string | null
          logo_url?: string | null
          max_participants?: number | null
          registration_enabled?: boolean
          starts_at: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          color_background?: string
          color_primary?: string
          color_secondary?: string
          created_at?: string
          created_by?: string | null
          description?: string
          ends_at?: string | null
          external_path?: string | null
          id?: string
          kind?: string
          location?: string | null
          logo_url?: string | null
          max_participants?: number | null
          registration_enabled?: boolean
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      lineups: {
        Row: {
          id: string
          is_captain: boolean
          match_id: string
          player_id: string
          position: string | null
          status: Database["public"]["Enums"]["lineup_status"]
          team_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_captain?: boolean
          match_id: string
          player_id: string
          position?: string | null
          status?: Database["public"]["Enums"]["lineup_status"]
          team_id: string
        }
        Update: {
          id?: string
          is_captain?: boolean
          match_id?: string
          player_id?: string
          position?: string | null
          status?: Database["public"]["Enums"]["lineup_status"]
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineups_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineups_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_events: {
        Row: {
          auto_generated: boolean
          created_at: string
          created_by: string | null
          id: string
          match_id: string
          minute: number | null
          period: number | null
          player_id: string | null
          related_player_id: string | null
          source_event_id: string | null
          team_id: string | null
          type: Database["public"]["Enums"]["event_type"]
        }
        ComputedFields: never
        Insert: {
          auto_generated?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          match_id: string
          minute?: number | null
          period?: number | null
          player_id?: string | null
          related_player_id?: string | null
          source_event_id?: string | null
          team_id?: string | null
          type: Database["public"]["Enums"]["event_type"]
        }
        Update: {
          auto_generated?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          match_id?: string
          minute?: number | null
          period?: number | null
          player_id?: string | null
          related_player_id?: string | null
          source_event_id?: string | null
          team_id?: string | null
          type?: Database["public"]["Enums"]["event_type"]
        }
        Relationships: [
          {
            foreignKeyName: "match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_related_player_id_fkey"
            columns: ["related_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_source_event_id_fkey"
            columns: ["source_event_id"]
            isOneToOne: false
            referencedRelation: "match_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_pauses: {
        Row: {
          created_by: string | null
          created_by_name: string | null
          duration_seconds: number | null
          id: string
          match_id: string
          period: number | null
          reason: string
          resumed_at: string | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          created_by_name?: string | null
          duration_seconds?: number | null
          id?: string
          match_id: string
          period?: number | null
          reason: string
          resumed_at?: string | null
          started_at?: string
        }
        Update: {
          created_by?: string | null
          created_by_name?: string | null
          duration_seconds?: number | null
          id?: string
          match_id?: string
          period?: number | null
          reason?: string
          resumed_at?: string | null
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_pauses_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          created_at: string
          current_period: number
          ended_at: string | null
          group_name: string | null
          id: string
          is_paused: boolean
          officials: NonNullable<Json>
          pause_reason: string | null
          paused_at: string | null
          period_started_at: string | null
          phase: string
          scheduled_at: string | null
          score_a: number
          score_b: number
          scorer_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["match_status"]
          team_a_id: string
          team_b_id: string
          total_paused_seconds: number
          tournament_id: string
          venue: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period?: number
          ended_at?: string | null
          group_name?: string | null
          id?: string
          is_paused?: boolean
          officials?: NonNullable<Json>
          pause_reason?: string | null
          paused_at?: string | null
          period_started_at?: string | null
          phase?: string
          scheduled_at?: string | null
          score_a?: number
          score_b?: number
          scorer_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          team_a_id: string
          team_b_id: string
          total_paused_seconds?: number
          tournament_id: string
          venue?: string | null
        }
        Update: {
          created_at?: string
          current_period?: number
          ended_at?: string | null
          group_name?: string | null
          id?: string
          is_paused?: boolean
          officials?: NonNullable<Json>
          pause_reason?: string | null
          paused_at?: string | null
          period_started_at?: string | null
          phase?: string
          scheduled_at?: string | null
          score_a?: number
          score_b?: number
          scorer_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["match_status"]
          team_a_id?: string
          team_b_id?: string
          total_paused_seconds?: number
          tournament_id?: string
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_scorer_id_fkey"
            columns: ["scorer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      mdn_assignments: {
        Row: {
          giver_id: string
          id: string
          receiver_id: string
        }
        ComputedFields: never
        Insert: {
          giver_id: string
          id?: string
          receiver_id: string
        }
        Update: {
          giver_id?: string
          id?: string
          receiver_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mdn_assignments_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: true
            referencedRelation: "mdn_participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mdn_assignments_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: true
            referencedRelation: "mdn_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      mdn_gift_ideas: {
        Row: {
          audience: string
          category: string | null
          created_at: string
          description: string
          id: string
          is_favorite: boolean
          kind: string
          photo_url: string | null
          price_approx: boolean
          price_fcfa: number | null
          price_max: number | null
          price_min: number | null
          sort_order: number
          stand: string | null
          title: string
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          audience?: string
          category?: string | null
          created_at?: string
          description?: string
          id?: string
          is_favorite?: boolean
          kind?: string
          photo_url?: string | null
          price_approx?: boolean
          price_fcfa?: number | null
          price_max?: number | null
          price_min?: number | null
          sort_order?: number
          stand?: string | null
          title: string
          updated_at?: string
          visible?: boolean
        }
        Update: {
          audience?: string
          category?: string | null
          created_at?: string
          description?: string
          id?: string
          is_favorite?: boolean
          kind?: string
          photo_url?: string | null
          price_approx?: boolean
          price_fcfa?: number | null
          price_max?: number | null
          price_min?: number | null
          sort_order?: number
          stand?: string | null
          title?: string
          updated_at?: string
          visible?: boolean
        }
        Relationships: []
      }
      mdn_gift_settings: {
        Row: {
          id: boolean
          updated_at: string
          whatsapp_number: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          updated_at?: string
          whatsapp_number?: string
        }
        Update: {
          id?: boolean
          updated_at?: string
          whatsapp_number?: string
        }
        Relationships: []
      }
      mdn_participants: {
        Row: {
          class_name: string
          created_at: string
          description: string
          failed_attempts: number
          full_name: string
          id: string
          locked_until: string | null
          photo_consent: boolean
          photo_path: string | null
          pin_hash: string
          token_hash: string | null
        }
        ComputedFields: never
        Insert: {
          class_name: string
          created_at?: string
          description: string
          failed_attempts?: number
          full_name: string
          id?: string
          locked_until?: string | null
          photo_consent: boolean
          photo_path?: string | null
          pin_hash: string
          token_hash?: string | null
        }
        Update: {
          class_name?: string
          created_at?: string
          description?: string
          failed_attempts?: number
          full_name?: string
          id?: string
          locked_until?: string | null
          photo_consent?: boolean
          photo_path?: string | null
          pin_hash?: string
          token_hash?: string | null
        }
        Relationships: []
      }
      mdn_settings: {
        Row: {
          draw_done_at: string | null
          hint1_unlocked_at: string | null
          hint2_unlocked_at: string | null
          hint3_unlocked_at: string | null
          hints_unlocked: number
          id: number
          registration_closes_at: string
          registration_opens_at: string
        }
        ComputedFields: never
        Insert: {
          draw_done_at?: string | null
          hint1_unlocked_at?: string | null
          hint2_unlocked_at?: string | null
          hint3_unlocked_at?: string | null
          hints_unlocked?: number
          id?: number
          registration_closes_at: string
          registration_opens_at?: string
        }
        Update: {
          draw_done_at?: string | null
          hint1_unlocked_at?: string | null
          hint2_unlocked_at?: string | null
          hint3_unlocked_at?: string | null
          hints_unlocked?: number
          id?: number
          registration_closes_at?: string
          registration_opens_at?: string
        }
        Relationships: []
      }
      players: {
        Row: {
          created_at: string
          id: string
          jersey_number: number | null
          name: string
          photo_url: string | null
          position: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          jersey_number?: number | null
          name: string
          photo_url?: string | null
          position?: string | null
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          jersey_number?: number | null
          name?: string
          photo_url?: string | null
          position?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          blocked_at: string | null
          blocked_by: string | null
          blocked_reason: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
        }
        Update: {
          blocked_at?: string | null
          blocked_by?: string | null
          blocked_reason?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
        }
        Relationships: []
      }
      santa_assignments: {
        Row: {
          drawn_at: string | null
          giver_id: string
          id: string
          recipient_id: string
          round_id: string
        }
        ComputedFields: never
        Insert: {
          drawn_at?: string | null
          giver_id: string
          id?: string
          recipient_id: string
          round_id: string
        }
        Update: {
          drawn_at?: string | null
          giver_id?: string
          id?: string
          recipient_id?: string
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "santa_assignments_giver_id_fkey"
            columns: ["giver_id"]
            isOneToOne: false
            referencedRelation: "santa_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "santa_assignments_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "santa_students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "santa_assignments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "santa_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      santa_classes: {
        Row: {
          created_at: string
          id: string
          join_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          join_code?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          join_code?: string
          name?: string
        }
        Relationships: []
      }
      santa_rounds: {
        Row: {
          budget_fcfa: number | null
          created_at: string
          gift_on: string | null
          id: string
          kind: string
          label: string
          opens_at: string
        }
        ComputedFields: never
        Insert: {
          budget_fcfa?: number | null
          created_at?: string
          gift_on?: string | null
          id?: string
          kind?: string
          label: string
          opens_at: string
        }
        Update: {
          budget_fcfa?: number | null
          created_at?: string
          gift_on?: string | null
          id?: string
          kind?: string
          label?: string
          opens_at?: string
        }
        Relationships: []
      }
      santa_students: {
        Row: {
          active: boolean
          claimed_at: string | null
          class_id: string
          created_at: string
          failed_attempts: number
          full_name: string
          id: string
          id_sex: number | null
          invite_code: string | null
          locked_until: string | null
          pin_hash: string | null
          token_hash: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          claimed_at?: string | null
          class_id: string
          created_at?: string
          failed_attempts?: number
          full_name: string
          id?: string
          id_sex?: number | null
          invite_code?: string | null
          locked_until?: string | null
          pin_hash?: string | null
          token_hash?: string | null
        }
        Update: {
          active?: boolean
          claimed_at?: string | null
          class_id?: string
          created_at?: string
          failed_attempts?: number
          full_name?: string
          id?: string
          id_sex?: number | null
          invite_code?: string | null
          locked_until?: string | null
          pin_hash?: string | null
          token_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "santa_students_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "santa_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "santa_students_id_sex_fkey"
            columns: ["id_sex"]
            isOneToOne: false
            referencedRelation: "sex"
            referencedColumns: ["id_sex"]
          },
        ]
      }
      sex: {
        Row: {
          id_sex: number
          intitule_sex: string | null
        }
        ComputedFields: never
        Insert: {
          id_sex?: number
          intitule_sex?: string | null
        }
        Update: {
          id_sex?: number
          intitule_sex?: string | null
        }
        Relationships: []
      }
      sports: {
        Row: {
          id: string
          name: string
          period_label: string
          periods: number
        }
        ComputedFields: never
        Insert: {
          id: string
          name: string
          period_label: string
          periods: number
        }
        Update: {
          id?: string
          name?: string
          period_label?: string
          periods?: number
        }
        Relationships: []
      }
      teams: {
        Row: {
          assistant_coach: string | null
          coach: string | null
          color: string
          created_at: string
          group_name: string | null
          id: string
          logo_url: string | null
          name: string
          short_name: string | null
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          assistant_coach?: string | null
          coach?: string | null
          color?: string
          created_at?: string
          group_name?: string | null
          id?: string
          logo_url?: string | null
          name: string
          short_name?: string | null
          tournament_id: string
        }
        Update: {
          assistant_coach?: string | null
          coach?: string | null
          color?: string
          created_at?: string
          group_name?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          short_name?: string | null
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          end_date: string | null
          format: Database["public"]["Enums"]["tournament_format"]
          id: string
          name: string
          sport_id: string
          start_date: string | null
          status: Database["public"]["Enums"]["tournament_status"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date?: string | null
          format?: Database["public"]["Enums"]["tournament_format"]
          id?: string
          name: string
          sport_id: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
        }
        Update: {
          created_at?: string
          end_date?: string | null
          format?: Database["public"]["Enums"]["tournament_format"]
          id?: string
          name?: string
          sport_id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["tournament_status"]
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      block_user: {
        Args: { p_reason?: string; p_user: string }
        Returns: undefined
      }
      close_open_pause: {
        Args: { _at: string; _match_id: string }
        Returns: number
      }
      cm__close_vote: { Args: Record<PropertyKey, never>; Returns: undefined }
      cm__next_question: { Args: { p_question_id?: string }; Returns: Json }
      cm__player_from_token: {
        Args: { p_token: string }
        Returns: {
          id: string
          joined_at: string
          last_seen: string
          pseudo: string
          token_hash: string
        }
        SetofOptions: {
          from: "*"
          to: "cm_players"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cm__require_admin: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cm__sync_live: { Args: Record<PropertyKey, never>; Returns: undefined }
      cm_close_vote: { Args: Record<PropertyKey, never>; Returns: undefined }
      cm_import_questions: { Args: { p_items: Json }; Returns: Json }
      cm_join: { Args: { p_code: string; p_pseudo: string }; Returns: Json }
      cm_kick_player: { Args: { p_id: string }; Returns: undefined }
      cm_next_question: { Args: { p_question_id?: string }; Returns: Json }
      cm_regenerate_code: { Args: Record<PropertyKey, never>; Returns: string }
      cm_reorder_questions: { Args: { p_ids: string[] }; Returns: undefined }
      cm_reset_session: { Args: { p_erase?: boolean }; Returns: undefined }
      cm_scores: { Args: { p_token?: string }; Returns: Json }
      cm_set_auto: {
        Args: {
          p_on: boolean
          p_reveal: number
          p_verdict: number
          p_vote: number
        }
        Returns: undefined
      }
      cm_set_settings: {
        Args: { p_adult: boolean; p_debate_seconds: number }
        Returns: undefined
      }
      cm_start_debate: { Args: Record<PropertyKey, never>; Returns: undefined }
      cm_start_session: {
        Args: { p_exclude_played?: boolean; p_shuffle?: boolean }
        Returns: string
      }
      cm_start_vote2: { Args: Record<PropertyKey, never>; Returns: undefined }
      cm_state: { Args: { p_token: string }; Returns: Json }
      cm_tick: { Args: Record<PropertyKey, never>; Returns: Json }
      cm_vote: { Args: { p_choice: string; p_token: string }; Returns: Json }
      event_participant_count: { Args: { p_event: string }; Returns: number }
      has_admin_permission: {
        Args: { _perm: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_blocked: { Args: { _user_id: string }; Returns: boolean }
      is_match_scorer: { Args: { _match_id: string }; Returns: boolean }
      join_event: { Args: { p_event: string }; Returns: undefined }
      leave_event: { Args: { p_event: string }; Returns: undefined }
      mdn_admin_delete_participant: { Args: { p_id: string }; Returns: string }
      mdn_cancel: { Args: { p_token: string }; Returns: Json }
      mdn_confirm_photo: {
        Args: { p_path: string; p_token: string }
        Returns: undefined
      }
      mdn_delete_all_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mdn_get_me: { Args: { p_token: string }; Returns: Json }
      mdn_login: { Args: { p_name: string; p_pin: string }; Returns: Json }
      mdn_my_target: { Args: { p_token: string }; Returns: Json }
      mdn_name_in_description: {
        Args: { p_desc: string; p_name: string }
        Returns: string
      }
      mdn_norm: { Args: { t: string }; Returns: string }
      mdn_participant_from_token: {
        Args: { p_token: string }
        Returns: {
          class_name: string
          created_at: string
          description: string
          failed_attempts: number
          full_name: string
          id: string
          locked_until: string | null
          photo_consent: boolean
          photo_path: string | null
          pin_hash: string
          token_hash: string | null
        }
        SetofOptions: {
          from: "*"
          to: "mdn_participants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mdn_phase: { Args: Record<PropertyKey, never>; Returns: string }
      mdn_photo_path_for: {
        Args: { p_token: string; p_which: string }
        Returns: string
      }
      mdn_prepare_photo: { Args: { p_token: string }; Returns: string }
      mdn_public_status: { Args: Record<PropertyKey, never>; Returns: Json }
      mdn_register: {
        Args: {
          p_class: string
          p_consent: boolean
          p_description: string
          p_name: string
          p_pin: string
        }
        Returns: Json
      }
      mdn_relock_last_hint: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mdn_run_draw: { Args: Record<PropertyKey, never>; Returns: number }
      mdn_set_closing_date: { Args: { p_closes: string }; Returns: undefined }
      mdn_unlock_next_hint: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      mdn_update_me: {
        Args: { p_class: string; p_description: string; p_token: string }
        Returns: Json
      }
      pause_match: {
        Args: { _match_id: string; _reason: string }
        Returns: undefined
      }
      recompute_match: { Args: { _match_id: string }; Returns: undefined }
      resume_match: { Args: { _match_id: string }; Returns: undefined }
      santa_classes_public: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      santa_generate_assignments: {
        Args: { p_class_id: string }
        Returns: number
      }
      santa_login: {
        Args: {
          p_class_code?: string
          p_class_id: string
          p_invite_code?: string
          p_pin: string
          p_student_id: string
        }
        Returns: Json
      }
      santa_me: { Args: { p_token: string }; Returns: Json }
      santa_random_invite: { Args: Record<PropertyKey, never>; Returns: string }
      santa_reveal: {
        Args: { p_round_id: string; p_token: string }
        Returns: Json
      }
      santa_roster: {
        Args: { p_class_code: string; p_class_id: string }
        Returns: {
          claimed: boolean
          full_name: string
          id: string
        }[]
      }
      santa_student_from_token: {
        Args: { p_token: string }
        Returns: {
          active: boolean
          claimed_at: string | null
          class_id: string
          created_at: string
          failed_attempts: number
          full_name: string
          id: string
          id_sex: number | null
          invite_code: string | null
          locked_until: string | null
          pin_hash: string | null
          token_hash: string | null
        }
        SetofOptions: {
          from: "*"
          to: "santa_students"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      unblock_user: { Args: { p_user: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "marqueur" | "super_admin"
      event_type:
        | "debut_match"
        | "changement_periode"
        | "fin_match"
        | "but"
        | "passe_decisive"
        | "carton_jaune"
        | "carton_rouge"
        | "hors_jeu"
        | "remplacement"
        | "panier_1"
        | "panier_2"
        | "panier_3"
        | "faute_personnelle"
        | "faute_technique"
        | "passe"
        | "steal"
        | "block"
        | "rebond"
        | "exclusion"
        | "faute"
        | "faute_main"
        | "coup_franc"
        | "corner"
        | "touche"
        | "penalty_accorde"
        | "penalty_manque"
        | "but_contre_son_camp"
        | "faute_offensive"
        | "faute_antisportive"
        | "faute_disqualifiante"
        | "faute_technique_coach"
        | "perte_balle"
        | "temps_mort"
      lineup_status: "titulaire" | "remplacant" | "reserve"
      match_status: "a_venir" | "en_cours" | "termine"
      tournament_format: "poules" | "elimination"
      tournament_status: "a_venir" | "en_cours" | "termine"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "marqueur", "super_admin"],
      event_type: [
        "debut_match",
        "changement_periode",
        "fin_match",
        "but",
        "passe_decisive",
        "carton_jaune",
        "carton_rouge",
        "hors_jeu",
        "remplacement",
        "panier_1",
        "panier_2",
        "panier_3",
        "faute_personnelle",
        "faute_technique",
        "passe",
        "steal",
        "block",
        "rebond",
        "exclusion",
        "faute",
        "faute_main",
        "coup_franc",
        "corner",
        "touche",
        "penalty_accorde",
        "penalty_manque",
        "but_contre_son_camp",
        "faute_offensive",
        "faute_antisportive",
        "faute_disqualifiante",
        "faute_technique_coach",
        "perte_balle",
        "temps_mort",
      ],
      lineup_status: ["titulaire", "remplacant", "reserve"],
      match_status: ["a_venir", "en_cours", "termine"],
      tournament_format: ["poules", "elimination"],
      tournament_status: ["a_venir", "en_cours", "termine"],
    },
  },
} as const
