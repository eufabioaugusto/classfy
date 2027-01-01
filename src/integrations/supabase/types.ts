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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {

      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      actions: {
        Row: {
          content_id: string | null
          course_id: string | null
          created_at: string
          id: string
          multiplier: number
          points: number
          type: Database["public"]["Enums"]["action_type"]
          user_id: string
          value: number
        }
        Insert: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          multiplier?: number
          points?: number
          type: Database["public"]["Enums"]["action_type"]
          user_id: string
          value?: number
        }
        Update: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          multiplier?: number
          points?: number
          type?: Database["public"]["Enums"]["action_type"]
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "actions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      actions_config: {
        Row: {
          action_type: Database["public"]["Enums"]["action_type"]
          active: boolean
          base_points: number
          base_value: number
          created_at: string
          id: string
        }
        Insert: {
          action_type: Database["public"]["Enums"]["action_type"]
          active?: boolean
          base_points?: number
          base_value?: number
          created_at?: string
          id?: string
        }
        Update: {
          action_type?: Database["public"]["Enums"]["action_type"]
          active?: boolean
          base_points?: number
          base_value?: number
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      anonymous_short_views: {
        Row: {
          content_id: string
          created_at: string
          id: string
          view_date: string
          viewer_hash: string
        }
        Insert: {
          content_id: string
          created_at?: string
          id?: string
          view_date?: string
          viewer_hash: string
        }
        Update: {
          content_id?: string
          created_at?: string
          id?: string
          view_date?: string
          viewer_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "anonymous_short_views_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      app_logs: {
        Row: {
          context: Json
          created_at: string
          event: string
          id: string
          level: string
          message: string | null
          metadata: Json
          request_id: string | null
          session_id: string | null
          source: string
          user_id: string | null
        }
        Insert: {
          context?: Json
          created_at?: string
          event: string
          id?: string
          level?: string
          message?: string | null
          metadata?: Json
          request_id?: string | null
          session_id?: string | null
          source: string
          user_id?: string | null
        }
        Update: {
          context?: Json
          created_at?: string
          event?: string
          id?: string
          level?: string
          message?: string | null
          metadata?: Json
          request_id?: string | null
          session_id?: string | null
          source?: string
          user_id?: string | null
        }
        Relationships: []
      }
      awards: {
        Row: {
          created_at: string
          description: string | null
          icon_url: string | null
          id: string
          name: string
          points_required: number | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon_url?: string | null
          id?: string
          name: string
          points_required?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          icon_url?: string | null
          id?: string
          name?: string
          points_required?: number | null
        }
        Relationships: []
      }
      badges: {
        Row: {
          created_at: string | null
          description: string | null
          icon_url: string | null
          id: string
          name: string
          requirement_type: string
          requirement_value: number | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          icon_url?: string | null
          id?: string
          name: string
          requirement_type: string
          requirement_value?: number | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          icon_url?: string | null
          id?: string
          name?: string
          requirement_type?: string
          requirement_value?: number | null
        }
        Relationships: []
      }
      blocked_users: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocked_users_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_users_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boosts: {
        Row: {
          audience_filters: Json | null
          audience_type: Database["public"]["Enums"]["audience_type"]
          clicks_count: number | null
          content_id: string | null
          course_id: string | null
          created_at: string | null
          daily_budget: number
          duration_days: number
          end_date: string | null
          id: string
          impressions_count: number | null
          objective: Database["public"]["Enums"]["boost_objective"]
          start_date: string | null
          status: Database["public"]["Enums"]["boost_status"]
          stripe_payment_intent_id: string | null
          total_budget: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          audience_filters?: Json | null
          audience_type?: Database["public"]["Enums"]["audience_type"]
          clicks_count?: number | null
          content_id?: string | null
          course_id?: string | null
          created_at?: string | null
          daily_budget: number
          duration_days: number
          end_date?: string | null
          id?: string
          impressions_count?: number | null
          objective: Database["public"]["Enums"]["boost_objective"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["boost_status"]
          stripe_payment_intent_id?: string | null
          total_budget?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          audience_filters?: Json | null
          audience_type?: Database["public"]["Enums"]["audience_type"]
          clicks_count?: number | null
          content_id?: string | null
          course_id?: string | null
          created_at?: string | null
          daily_budget?: number
          duration_days?: number
          end_date?: string | null
          id?: string
          impressions_count?: number | null
          objective?: Database["public"]["Enums"]["boost_objective"]
          start_date?: string | null
          status?: Database["public"]["Enums"]["boost_status"]
          stripe_payment_intent_id?: string | null
          total_budget?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boosts_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boosts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boosts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          content_id: string
          created_at: string
          id: string
          parent_id: string | null
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content_id: string
          created_at?: string
          id?: string
          parent_id?: string | null
          text: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      content_metrics: {
        Row: {
          content_id: string
          created_at: string
          event: string
          id: string
          user_id: string
        }
        Insert: {
          content_id: string
          created_at?: string
          event: string
          id?: string
          user_id: string
        }
        Update: {
          content_id?: string
          created_at?: string
          event?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_metrics_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      content_shares: {
        Row: {
          channel: string
          content_id: string | null
          course_id: string | null
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          channel: string
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          channel?: string
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_shares_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_shares_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_shares_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      content_views: {
        Row: {
          content_id: string | null
          course_id: string | null
          created_at: string | null
          first_viewed_at: string | null
          hidden_from_history_at: string | null
          id: string
          last_viewed_at: string | null
          total_watch_time_seconds: number | null
          updated_at: string | null
          user_id: string
          view_count: number | null
          view_date: string
        }
        Insert: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string | null
          first_viewed_at?: string | null
          hidden_from_history_at?: string | null
          id?: string
          last_viewed_at?: string | null
          total_watch_time_seconds?: number | null
          updated_at?: string | null
          user_id: string
          view_count?: number | null
          view_date?: string
        }
        Update: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string | null
          first_viewed_at?: string | null
          hidden_from_history_at?: string | null
          id?: string
          last_viewed_at?: string | null
          total_watch_time_seconds?: number | null
          updated_at?: string | null
          user_id?: string
          view_count?: number | null
          view_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_views_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_views_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      contents: {
        Row: {
          attribution_text: string | null
          bunny_hls_url: string | null
          bunny_library_id: string | null
          bunny_status: string | null
          bunny_thumbnail_url: string | null
          bunny_video_id: string | null
          category_id: string | null
          content_type: Database["public"]["Enums"]["content_type"]
          created_at: string
          creator_id: string
          description: string | null
          discount: number | null
          duration_minutes: number | null
          duration_seconds: number | null
          file_url: string | null
          id: string
          is_curated: boolean
          is_free: boolean
          lesson_count: number | null
          license_type: string | null
          minimum_tier: string | null
          likes_count: number | null
          media_asset_id: string | null
          price: number | null
          published_at: string | null
          required_plan: Database["public"]["Enums"]["plan_type"] | null
          source_url: string | null
          status: string | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          updated_at: string
          video_provider: string | null
          video_url: string | null
          views_count: number | null
          visibility: Database["public"]["Enums"]["content_visibility"] | null
        }
        Insert: {
          attribution_text?: string | null
          bunny_hls_url?: string | null
          bunny_library_id?: string | null
          bunny_status?: string | null
          bunny_thumbnail_url?: string | null
          bunny_video_id?: string | null
          category_id?: string | null
          content_type: Database["public"]["Enums"]["content_type"]
          created_at?: string
          creator_id: string
          description?: string | null
          discount?: number | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          file_url?: string | null
          id?: string
          is_curated?: boolean
          is_free?: boolean
          lesson_count?: number | null
          license_type?: string | null
          minimum_tier?: string | null
          likes_count?: number | null
          media_asset_id?: string | null
          price?: number | null
          published_at?: string | null
          required_plan?: Database["public"]["Enums"]["plan_type"] | null
          source_url?: string | null
          status?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          video_provider?: string | null
          video_url?: string | null
          views_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"] | null
        }
        Update: {
          attribution_text?: string | null
          bunny_hls_url?: string | null
          bunny_library_id?: string | null
          bunny_status?: string | null
          bunny_thumbnail_url?: string | null
          bunny_video_id?: string | null
          category_id?: string | null
          content_type?: Database["public"]["Enums"]["content_type"]
          created_at?: string
          creator_id?: string
          description?: string | null
          discount?: number | null
          duration_minutes?: number | null
          duration_seconds?: number | null
          file_url?: string | null
          id?: string
          is_curated?: boolean
          is_free?: boolean
          lesson_count?: number | null
          license_type?: string | null
          minimum_tier?: string | null
          likes_count?: number | null
          media_asset_id?: string | null
          price?: number | null
          published_at?: string | null
          required_plan?: Database["public"]["Enums"]["plan_type"] | null
          source_url?: string | null
          status?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          video_provider?: string | null
          video_url?: string | null
          views_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"] | null
        }
        Relationships: [
          {
            foreignKeyName: "contents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contents_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contents_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          is_archived: boolean
          is_muted: boolean
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          is_archived?: boolean
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      course_enrollments: {
        Row: {
          completed_at: string | null
          completed_lessons: string[] | null
          course_id: string
          enrolled_at: string
          id: string
          last_lesson_id: string | null
          progress_percent: number | null
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          completed_lessons?: string[] | null
          course_id: string
          enrolled_at?: string
          id?: string
          last_lesson_id?: string | null
          progress_percent?: number | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          completed_lessons?: string[] | null
          course_id?: string
          enrolled_at?: string
          id?: string
          last_lesson_id?: string | null
          progress_percent?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_enrollments_last_lesson_id_fkey"
            columns: ["last_lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lesson_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          course_id: string
          created_at: string
          id: string
          last_position_seconds: number
          lesson_id: string
          progress_percent: number
          updated_at: string
          user_id: string
          watched_seconds: number
        }
        Insert: {
          completed?: boolean
          completed_at?: string | null
          course_id: string
          created_at?: string
          id?: string
          last_position_seconds?: number
          lesson_id: string
          progress_percent?: number
          updated_at?: string
          user_id: string
          watched_seconds?: number
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          course_id?: string
          created_at?: string
          id?: string
          last_position_seconds?: number
          lesson_id?: string
          progress_percent?: number
          updated_at?: string
          user_id?: string
          watched_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_lesson_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lesson_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lessons: {
        Row: {
          body: string | null
          content_id: string | null
          course_id: string
          created_at: string
          description: string | null
          duration_seconds: number | null
          id: string
          is_preview: boolean | null
          lesson_type: string
          media_asset_id: string | null
          module_id: string
          order_index: number
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          body?: string | null
          content_id?: string | null
          course_id: string
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_preview?: boolean | null
          lesson_type?: string
          media_asset_id?: string | null
          module_id: string
          order_index: number
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          body?: string | null
          content_id?: string | null
          course_id?: string
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_preview?: boolean | null
          lesson_type?: string
          media_asset_id?: string | null
          module_id?: string
          order_index?: number
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_lessons_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lessons_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      course_materials: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          file_size: number | null
          file_type: string
          file_url: string
          id: string
          lesson_id: string | null
          module_id: string | null
          title: string
        }
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          file_size?: number | null
          file_type: string
          file_url: string
          id?: string
          lesson_id?: string | null
          module_id?: string | null
          title: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          file_size?: number | null
          file_type?: string
          file_url?: string
          id?: string
          lesson_id?: string | null
          module_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_materials_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_materials_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_materials_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      course_modules: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          order_index: number
          title: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          order_index: number
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          order_index?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_quizzes: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          max_attempts: number | null
          module_id: string | null
          order_index: number
          passing_score: number | null
          questions: Json
          title: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          max_attempts?: number | null
          module_id?: string | null
          order_index: number
          passing_score?: number | null
          questions: Json
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          max_attempts?: number | null
          module_id?: string | null
          order_index?: number
          passing_score?: number | null
          questions?: Json
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_quizzes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_quizzes_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          access_days: number | null
          access_type: string
          allow_comments: boolean
          allow_downloads: boolean
          allow_reviews: boolean
          created_at: string
          creator_id: string
          description: string | null
          discount: number | null
          id: string
          title_art_url: string | null
          card_source_url: string | null
          hero_url: string | null
          hero_position: number
          issue_certificate: boolean
          lesson_order: string
          level: string | null
          minimum_tier: string | null
          likes_count: number | null
          price: number | null
          published_at: string | null
          requirements: string | null
          status: string
          students_count: number | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          total_duration_seconds: number | null
          total_lessons: number | null
          updated_at: string
          views_count: number | null
          visibility: Database["public"]["Enums"]["content_visibility"] | null
          what_you_learn: string | null
        }
        Insert: {
          access_days?: number | null
          access_type?: string
          allow_comments?: boolean
          allow_downloads?: boolean
          allow_reviews?: boolean
          created_at?: string
          creator_id: string
          description?: string | null
          discount?: number | null
          id?: string
          title_art_url?: string | null
          card_source_url?: string | null
          hero_url?: string | null
          hero_position?: number
          issue_certificate?: boolean
          lesson_order?: string
          level?: string | null
          minimum_tier?: string | null
          likes_count?: number | null
          price?: number | null
          published_at?: string | null
          requirements?: string | null
          status?: string
          students_count?: number | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          total_duration_seconds?: number | null
          total_lessons?: number | null
          updated_at?: string
          views_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"] | null
          what_you_learn?: string | null
        }
        Update: {
          access_days?: number | null
          access_type?: string
          allow_comments?: boolean
          allow_downloads?: boolean
          allow_reviews?: boolean
          created_at?: string
          creator_id?: string
          description?: string | null
          discount?: number | null
          id?: string
          title_art_url?: string | null
          card_source_url?: string | null
          hero_url?: string | null
          hero_position?: number
          issue_certificate?: boolean
          lesson_order?: string
          level?: string | null
          minimum_tier?: string | null
          likes_count?: number | null
          price?: number | null
          published_at?: string | null
          requirements?: string | null
          status?: string
          students_count?: number | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          total_duration_seconds?: number | null
          total_lessons?: number | null
          updated_at?: string
          views_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"] | null
          what_you_learn?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "courses_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_milestone_progress: {
        Row: {
          claimed: boolean
          claimed_at: string | null
          completed_at: string | null
          created_at: string
          creator_id: string
          current_value: number
          id: string
          milestone_id: string
          reward_event_id: string | null
          reward_points: number
          reward_status: string
          updated_at: string
        }
        Insert: {
          claimed?: boolean
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          creator_id: string
          current_value?: number
          id?: string
          milestone_id: string
          reward_event_id?: string | null
          reward_points?: number
          reward_status?: string
          updated_at?: string
        }
        Update: {
          claimed?: boolean
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string
          creator_id?: string
          current_value?: number
          id?: string
          milestone_id?: string
          reward_event_id?: string | null
          reward_points?: number
          reward_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_milestone_progress_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_milestone_progress_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "creator_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_milestone_progress_reward_event_id_fkey"
            columns: ["reward_event_id"]
            isOneToOne: false
            referencedRelation: "reward_events"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_milestones: {
        Row: {
          active: boolean
          badge_id: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          milestone_type: string
          milestone_value: number
          order_index: number
          reward_enabled: boolean
          reward_points: number
          rewards_started_at: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          badge_id?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          milestone_type: string
          milestone_value: number
          order_index?: number
          reward_enabled?: boolean
          reward_points?: number
          rewards_started_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          badge_id?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          milestone_type?: string
          milestone_value?: number
          order_index?: number
          reward_enabled?: boolean
          reward_points?: number
          rewards_started_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_milestones_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_requests: {
        Row: {
          admin_notes: string | null
          bio: string | null
          channel_name: string
          created_at: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["creator_status"]
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          bio?: string | null
          channel_name: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["creator_status"]
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          bio?: string | null
          channel_name?: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["creator_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      economic_admin_audit: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          new_value: Json | null
          old_value: Json | null
          reason: string
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          reason: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "economic_admin_audit_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      economic_cycle_users: {
        Row: {
          calculated_share: number | null
          created_at: string
          creator_points: number
          cycle_id: string
          cycle_points: number
          id: string
          maturation_days: number | null
          payout_status: string | null
          performance_points: number
          plan_at_close: Database["public"]["Enums"]["plan_type"] | null
          points_liquidated_at: string | null
          qualification_details: Json
          qualification_evaluated_at: string | null
          qualification_points: number
          qualified_for_pool: boolean
          updated_at: string
          user_id: string
          user_points: number
        }
        Insert: {
          calculated_share?: number | null
          created_at?: string
          creator_points?: number
          cycle_id: string
          cycle_points?: number
          id?: string
          maturation_days?: number | null
          payout_status?: string | null
          performance_points?: number
          plan_at_close?: Database["public"]["Enums"]["plan_type"] | null
          points_liquidated_at?: string | null
          qualification_details?: Json
          qualification_evaluated_at?: string | null
          qualification_points?: number
          qualified_for_pool?: boolean
          updated_at?: string
          user_id: string
          user_points?: number
        }
        Update: {
          calculated_share?: number | null
          created_at?: string
          creator_points?: number
          cycle_id?: string
          cycle_points?: number
          id?: string
          maturation_days?: number | null
          payout_status?: string | null
          performance_points?: number
          plan_at_close?: Database["public"]["Enums"]["plan_type"] | null
          points_liquidated_at?: string | null
          qualification_details?: Json
          qualification_evaluated_at?: string | null
          qualification_points?: number
          qualified_for_pool?: boolean
          updated_at?: string
          user_id?: string
          user_points?: number
        }
        Relationships: [
          {
            foreignKeyName: "economic_cycle_users_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "economic_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      economic_cycles: {
        Row: {
          closed_at: string | null
          created_at: string
          distributed_amount: number
          economy_version: number
          eligible_net_revenue: number
          gross_revenue: number
          id: string
          pool_percentage: number
          prm: number
          rbm: number
          settings_snapshot: Json
          status: string
          total_creator_points: number
          total_performance_points: number
          total_user_points: number
          updated_at: string
          year_month: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          distributed_amount?: number
          economy_version?: number
          eligible_net_revenue?: number
          gross_revenue?: number
          id?: string
          pool_percentage?: number
          prm?: number
          rbm?: number
          settings_snapshot?: Json
          status?: string
          total_creator_points?: number
          total_performance_points?: number
          total_user_points?: number
          updated_at?: string
          year_month: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          distributed_amount?: number
          economy_version?: number
          eligible_net_revenue?: number
          gross_revenue?: number
          id?: string
          pool_percentage?: number
          prm?: number
          rbm?: number
          settings_snapshot?: Json
          status?: string
          total_creator_points?: number
          total_performance_points?: number
          total_user_points?: number
          updated_at?: string
          year_month?: string
        }
        Relationships: []
      }
      economic_growth_checkpoints: {
        Row: {
          created_at: string
          paid_users_at_reach: number | null
          reached_at: string | null
          reason: string | null
          recorded_by: string | null
          threshold: number
        }
        Insert: {
          created_at?: string
          paid_users_at_reach?: number | null
          reached_at?: string | null
          reason?: string | null
          recorded_by?: string | null
          threshold: number
        }
        Update: {
          created_at?: string
          paid_users_at_reach?: number | null
          reached_at?: string | null
          reason?: string | null
          recorded_by?: string | null
          threshold?: number
        }
        Relationships: [
          {
            foreignKeyName: "economic_growth_checkpoints_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          content_id: string | null
          course_id: string | null
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      featured_creators: {
        Row: {
          background_image_url: string
          badge_text: string
          commission_link: string | null
          created_at: string | null
          creator_id: string
          description: string
          featured_image_url: string
          hero_image_url: string | null
          id: string
          link_url: string
          order_index: number
          short_bio: string | null
          show_on_home: boolean
          skills: Json | null
          slug: string | null
          total_duration_seconds: number | null
          total_videos: number | null
          trailer_url: string | null
          updated_at: string | null
        }
        Insert: {
          background_image_url: string
          badge_text?: string
          commission_link?: string | null
          created_at?: string | null
          creator_id: string
          description: string
          featured_image_url: string
          hero_image_url?: string | null
          id?: string
          link_url: string
          order_index?: number
          short_bio?: string | null
          show_on_home?: boolean
          skills?: Json | null
          slug?: string | null
          total_duration_seconds?: number | null
          total_videos?: number | null
          trailer_url?: string | null
          updated_at?: string | null
        }
        Update: {
          background_image_url?: string
          badge_text?: string
          commission_link?: string | null
          created_at?: string | null
          creator_id?: string
          description?: string
          featured_image_url?: string
          hero_image_url?: string | null
          id?: string
          link_url?: string
          order_index?: number
          short_bio?: string | null
          show_on_home?: boolean
          skills?: Json | null
          slug?: string | null
          total_duration_seconds?: number | null
          total_videos?: number | null
          trailer_url?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "featured_creators_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      home_hero_settings: {
        Row: {
          alignment: string
          chip_label: string | null
          content_id: string
          created_at: string
          description: string | null
          eyebrow_label: string
          id: number
          image_position: string
          is_active: boolean
          primary_href: string | null
          primary_label: string
          secondary_href: string | null
          secondary_label: string
          show_chip: boolean
          show_secondary: boolean
          thumbnail_url: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          alignment?: string
          chip_label?: string | null
          content_id: string
          created_at?: string
          description?: string | null
          eyebrow_label?: string
          id?: number
          image_position?: string
          is_active?: boolean
          primary_href?: string | null
          primary_label?: string
          secondary_href?: string | null
          secondary_label?: string
          show_chip?: boolean
          show_secondary?: boolean
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          alignment?: string
          chip_label?: string | null
          content_id?: string
          created_at?: string
          description?: string | null
          eyebrow_label?: string
          id?: number
          image_position?: string
          is_active?: boolean
          primary_href?: string | null
          primary_label?: string
          secondary_href?: string | null
          secondary_label?: string
          show_chip?: boolean
          show_secondary?: boolean
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_hero_settings_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      live_gift_transactions: {
        Row: {
          amount: number
          created_at: string
          creator_id: string
          creator_share: number
          gift_id: string
          id: string
          live_id: string
          platform_share: number
          sender_id: string
          status: string | null
          stripe_payment_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          creator_id: string
          creator_share: number
          gift_id: string
          id?: string
          live_id: string
          platform_share: number
          sender_id: string
          status?: string | null
          stripe_payment_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          creator_id?: string
          creator_share?: number
          gift_id?: string
          id?: string
          live_id?: string
          platform_share?: number
          sender_id?: string
          status?: string | null
          stripe_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "live_gift_transactions_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_gift_transactions_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "live_gifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_gift_transactions_live_id_fkey"
            columns: ["live_id"]
            isOneToOne: false
            referencedRelation: "lives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_gift_transactions_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      live_gifts: {
        Row: {
          active: boolean | null
          animation_type: string | null
          color: string | null
          created_at: string
          icon: string
          id: string
          name: string
          order_index: number | null
          price: number
        }
        Insert: {
          active?: boolean | null
          animation_type?: string | null
          color?: string | null
          created_at?: string
          icon: string
          id?: string
          name: string
          order_index?: number | null
          price: number
        }
        Update: {
          active?: boolean | null
          animation_type?: string | null
          color?: string | null
          created_at?: string
          icon?: string
          id?: string
          name?: string
          order_index?: number | null
          price?: number
        }
        Relationships: []
      }
      live_messages: {
        Row: {
          content: string
          created_at: string
          gift_id: string | null
          id: string
          is_pinned: boolean | null
          live_id: string
          type: Database["public"]["Enums"]["live_message_type"]
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          gift_id?: string | null
          id?: string
          is_pinned?: boolean | null
          live_id: string
          type?: Database["public"]["Enums"]["live_message_type"]
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          gift_id?: string | null
          id?: string
          is_pinned?: boolean | null
          live_id?: string
          type?: Database["public"]["Enums"]["live_message_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_messages_gift_id_fkey"
            columns: ["gift_id"]
            isOneToOne: false
            referencedRelation: "live_gifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_messages_live_id_fkey"
            columns: ["live_id"]
            isOneToOne: false
            referencedRelation: "lives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      live_viewers: {
        Row: {
          id: string
          is_active: boolean | null
          joined_at: string
          left_at: string | null
          live_id: string
          user_id: string
        }
        Insert: {
          id?: string
          is_active?: boolean | null
          joined_at?: string
          left_at?: string | null
          live_id: string
          user_id: string
        }
        Update: {
          id?: string
          is_active?: boolean | null
          joined_at?: string
          left_at?: string | null
          live_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_viewers_live_id_fkey"
            columns: ["live_id"]
            isOneToOne: false
            referencedRelation: "lives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_viewers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lives: {
        Row: {
          chat_enabled: boolean | null
          followers_notified_at: string | null
          created_at: string
          creator_id: string
          description: string | null
          ended_at: string | null
          gifts_enabled: boolean | null
          id: string
          peak_viewers: number | null
          playback_url: string | null
          price: number | null
          recording_url: string | null
          scheduled_for: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["live_status"]
          stream_key: string | null
          thumbnail_url: string | null
          title: string
          total_gifts_value: number | null
          updated_at: string
          viewer_count: number | null
          visibility: Database["public"]["Enums"]["content_visibility"]
        }
        Insert: {
          chat_enabled?: boolean | null
          followers_notified_at?: string | null
          created_at?: string
          creator_id: string
          description?: string | null
          ended_at?: string | null
          gifts_enabled?: boolean | null
          id?: string
          peak_viewers?: number | null
          playback_url?: string | null
          price?: number | null
          recording_url?: string | null
          scheduled_for?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["live_status"]
          stream_key?: string | null
          thumbnail_url?: string | null
          title: string
          total_gifts_value?: number | null
          updated_at?: string
          viewer_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"]
        }
        Update: {
          chat_enabled?: boolean | null
          followers_notified_at?: string | null
          created_at?: string
          creator_id?: string
          description?: string | null
          ended_at?: string | null
          gifts_enabled?: boolean | null
          id?: string
          peak_viewers?: number | null
          playback_url?: string | null
          price?: number | null
          recording_url?: string | null
          scheduled_for?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["live_status"]
          stream_key?: string | null
          thumbnail_url?: string | null
          title?: string
          total_gifts_value?: number | null
          updated_at?: string
          viewer_count?: number | null
          visibility?: Database["public"]["Enums"]["content_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "lives_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_materials: {
        Row: {
          active: boolean
          category: string
          created_at: string
          description: string | null
          file_url: string | null
          id: string
          thumbnail_url: string | null
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          file_url?: string | null
          id?: string
          thumbnail_url?: string | null
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          file_url?: string | null
          id?: string
          thumbnail_url?: string | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      media_assets: {
        Row: {
          abandoned_at: string | null
          active_provider_binding_id: string | null
          aspect_ratio: string | null
          content_id: string | null
          created_at: string
          duration_seconds: number | null
          height: number | null
          id: string
          ingest_mode: Database["public"]["Enums"]["media_ingest_mode"]
          master_storage_key: string | null
          master_storage_provider: string | null
          media_type: string
          owner_id: string
          publication_draft_id: string | null
          status: Database["public"]["Enums"]["media_asset_status"]
          updated_at: string
          width: number | null
        }
        Insert: {
          abandoned_at?: string | null
          active_provider_binding_id?: string | null
          aspect_ratio?: string | null
          content_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          ingest_mode?: Database["public"]["Enums"]["media_ingest_mode"]
          master_storage_key?: string | null
          master_storage_provider?: string | null
          media_type?: string
          owner_id: string
          publication_draft_id?: string | null
          status?: Database["public"]["Enums"]["media_asset_status"]
          updated_at?: string
          width?: number | null
        }
        Update: {
          abandoned_at?: string | null
          active_provider_binding_id?: string | null
          aspect_ratio?: string | null
          content_id?: string | null
          created_at?: string
          duration_seconds?: number | null
          height?: number | null
          id?: string
          ingest_mode?: Database["public"]["Enums"]["media_ingest_mode"]
          master_storage_key?: string | null
          master_storage_provider?: string | null
          media_type?: string
          owner_id?: string
          publication_draft_id?: string | null
          status?: Database["public"]["Enums"]["media_asset_status"]
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_active_binding_fkey"
            columns: ["active_provider_binding_id"]
            isOneToOne: false
            referencedRelation: "media_provider_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_assets_publication_draft_id_fkey"
            columns: ["publication_draft_id"]
            isOneToOne: false
            referencedRelation: "publication_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      media_provider_assets: {
        Row: {
          created_at: string
          id: string
          last_event_at: string | null
          last_event_id: string | null
          media_asset_id: string
          playback_policy: string
          provider: string
          provider_asset_id: string | null
          provider_metadata: Json
          provider_playback_id: string | null
          provider_upload_id: string | null
          status: Database["public"]["Enums"]["media_asset_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_event_at?: string | null
          last_event_id?: string | null
          media_asset_id: string
          playback_policy?: string
          provider: string
          provider_asset_id?: string | null
          provider_metadata?: Json
          provider_playback_id?: string | null
          provider_upload_id?: string | null
          status?: Database["public"]["Enums"]["media_asset_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          last_event_at?: string | null
          last_event_id?: string | null
          media_asset_id?: string
          playback_policy?: string
          provider?: string
          provider_asset_id?: string | null
          provider_metadata?: Json
          provider_playback_id?: string | null
          provider_upload_id?: string | null
          status?: Database["public"]["Enums"]["media_asset_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_provider_assets_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      message_settings: {
        Row: {
          created_at: string
          id: string
          privacy_mode: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          privacy_mode?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          privacy_mode?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_read: boolean
          is_request: boolean
          request_status: string | null
          sender_id: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          is_request?: boolean
          request_status?: string | null
          sender_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          is_request?: boolean
          request_status?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          related_content_id: string | null
          related_live_id: string | null
          related_reward_id: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          related_content_id?: string | null
          related_live_id?: string | null
          related_reward_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          related_content_id?: string | null
          related_live_id?: string | null
          related_reward_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_related_content_id_fkey"
            columns: ["related_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_live_id_fkey"
            columns: ["related_live_id"]
            isOneToOne: false
            referencedRelation: "lives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_reward_id_fkey"
            columns: ["related_reward_id"]
            isOneToOne: false
            referencedRelation: "reward_events"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          billing_id: string | null
          bio: string | null
          cover_image_url: string | null
          created_at: string
          creator_bio: string | null
          creator_channel_name: string | null
          creator_status: Database["public"]["Enums"]["creator_status"]
          difficulties: Json | null
          display_name: string
          entitlement_source: string
          expo_push_token: string | null
          id: string
          interests: Json | null
          pending_plan: Database["public"]["Enums"]["plan_type"] | null
          pending_plan_effective_at: string | null
          plan: Database["public"]["Enums"]["plan_type"]
          plan_expires_at: string | null
          stripe_subscription_id: string | null
          subscription_grace_until: string | null
          subscription_plan: Database["public"]["Enums"]["plan_type"] | null
          subscription_state_event_at: string | null
          subscription_status: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          billing_id?: string | null
          bio?: string | null
          cover_image_url?: string | null
          created_at?: string
          creator_bio?: string | null
          creator_channel_name?: string | null
          creator_status?: Database["public"]["Enums"]["creator_status"]
          difficulties?: Json | null
          display_name: string
          entitlement_source?: string
          expo_push_token?: string | null
          id: string
          interests?: Json | null
          pending_plan?: Database["public"]["Enums"]["plan_type"] | null
          pending_plan_effective_at?: string | null
          plan?: Database["public"]["Enums"]["plan_type"]
          plan_expires_at?: string | null
          stripe_subscription_id?: string | null
          subscription_grace_until?: string | null
          subscription_plan?: Database["public"]["Enums"]["plan_type"] | null
          subscription_state_event_at?: string | null
          subscription_status?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          billing_id?: string | null
          bio?: string | null
          cover_image_url?: string | null
          created_at?: string
          creator_bio?: string | null
          creator_channel_name?: string | null
          creator_status?: Database["public"]["Enums"]["creator_status"]
          difficulties?: Json | null
          display_name?: string
          entitlement_source?: string
          expo_push_token?: string | null
          id?: string
          interests?: Json | null
          pending_plan?: Database["public"]["Enums"]["plan_type"] | null
          pending_plan_effective_at?: string | null
          plan?: Database["public"]["Enums"]["plan_type"]
          plan_expires_at?: string | null
          stripe_subscription_id?: string | null
          subscription_grace_until?: string | null
          subscription_plan?: Database["public"]["Enums"]["plan_type"] | null
          subscription_state_event_at?: string | null
          subscription_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      prospects: {
        Row: {
          channel_id: string
          channel_name: string
          channel_url: string | null
          contact_email: string | null
          contacted_at: string | null
          created_at: string
          id: string
          instagram_handle: string | null
          niche: string | null
          notes: string | null
          outreach_channel: string | null
          score: number | null
          size_tier: string | null
          status: string
          subscriber_count: number | null
          template_used: string | null
          updated_at: string
          video_count: number | null
          view_count: number | null
        }
        Insert: {
          channel_id: string
          channel_name: string
          channel_url?: string | null
          contact_email?: string | null
          contacted_at?: string | null
          created_at?: string
          id?: string
          instagram_handle?: string | null
          niche?: string | null
          notes?: string | null
          outreach_channel?: string | null
          score?: number | null
          size_tier?: string | null
          status?: string
          subscriber_count?: number | null
          template_used?: string | null
          updated_at?: string
          video_count?: number | null
          view_count?: number | null
        }
        Update: {
          channel_id?: string
          channel_name?: string
          channel_url?: string | null
          contact_email?: string | null
          contacted_at?: string | null
          created_at?: string
          id?: string
          instagram_handle?: string | null
          niche?: string | null
          notes?: string | null
          outreach_channel?: string | null
          score?: number | null
          size_tier?: string | null
          status?: string
          subscriber_count?: number | null
          template_used?: string | null
          updated_at?: string
          video_count?: number | null
          view_count?: number | null
        }
        Relationships: []
      }
      publication_draft_assets: {
        Row: {
          created_at: string
          draft_id: string
          media_asset_id: string
          slot_key: string
        }
        Insert: {
          created_at?: string
          draft_id: string
          media_asset_id: string
          slot_key: string
        }
        Update: {
          created_at?: string
          draft_id?: string
          media_asset_id?: string
          slot_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_draft_assets_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "publication_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_draft_assets_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      publication_draft_files: {
        Row: {
          bucket: string
          created_at: string
          draft_id: string
          file_name: string
          id: string
          mime_type: string | null
          object_path: string
          owner_id: string
          size_bytes: number | null
          state: string
          updated_at: string
        }
        Insert: {
          bucket: string
          created_at?: string
          draft_id: string
          file_name: string
          id?: string
          mime_type?: string | null
          object_path: string
          owner_id: string
          size_bytes?: number | null
          state?: string
          updated_at?: string
        }
        Update: {
          bucket?: string
          created_at?: string
          draft_id?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          object_path?: string
          owner_id?: string
          size_bytes?: number | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_draft_files_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "publication_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_draft_files_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      publication_drafts: {
        Row: {
          created_at: string
          draft_key: string
          id: string
          kind: string
          owner_id: string
          payload: Json
          revision: number
          source_id: string | null
          source_type: string | null
          state: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          draft_key: string
          id?: string
          kind: string
          owner_id: string
          payload?: Json
          revision?: number
          source_id?: string | null
          source_type?: string | null
          state?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          draft_key?: string
          id?: string
          kind?: string
          owner_id?: string
          payload?: Json
          revision?: number
          source_id?: string | null
          source_type?: string | null
          state?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_drafts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      publication_format_rules: {
        Row: {
          allowed_mime_types: string[]
          cover_ratio: string
          kind: string
          max_duration_seconds: number | null
          media_type: string | null
          updated_at: string
        }
        Insert: {
          allowed_mime_types?: string[]
          cover_ratio: string
          kind: string
          max_duration_seconds?: number | null
          media_type?: string | null
          updated_at?: string
        }
        Update: {
          allowed_mime_types?: string[]
          cover_ratio?: string
          kind?: string
          max_duration_seconds?: number | null
          media_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      publication_submissions: {
        Row: {
          created_at: string
          draft_id: string | null
          id: string
          kind: string
          owner_id: string
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          snapshot: Json
          source_id: string | null
          source_type: string
          status: string
        }
        Insert: {
          created_at?: string
          draft_id?: string | null
          id?: string
          kind: string
          owner_id: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          snapshot: Json
          source_id?: string | null
          source_type: string
          status?: string
        }
        Update: {
          created_at?: string
          draft_id?: string | null
          id?: string
          kind?: string
          owner_id?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          snapshot?: Json
          source_id?: string | null
          source_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "publication_submissions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "publication_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_submissions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "publication_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchased_contents: {
        Row: {
          chargeback_amount: number
          classfy_amount: number
          classfy_percent: number
          content_id: string
          creator_amount: number
          creator_id: string | null
          creator_percent: number
          discount_applied: number | null
          gross_amount: number
          id: string
          payment_fee_amount: number
          price_paid: number
          processed_at: string | null
          purchased_at: string | null
          refunded_amount: number
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          tax_amount: number
          user_id: string
        }
        Insert: {
          chargeback_amount?: number
          classfy_amount?: number
          classfy_percent?: number
          content_id: string
          creator_amount?: number
          creator_id?: string | null
          creator_percent?: number
          discount_applied?: number | null
          gross_amount?: number
          id?: string
          payment_fee_amount?: number
          price_paid: number
          processed_at?: string | null
          purchased_at?: string | null
          refunded_amount?: number
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          user_id: string
        }
        Update: {
          chargeback_amount?: number
          classfy_amount?: number
          classfy_percent?: number
          content_id?: string
          creator_amount?: number
          creator_id?: string | null
          creator_percent?: number
          discount_applied?: number | null
          gross_amount?: number
          id?: string
          payment_fee_amount?: number
          price_paid?: number
          processed_at?: string | null
          purchased_at?: string | null
          refunded_amount?: number
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchased_contents_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchased_contents_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          answers: Json
          completed_at: string | null
          id: string
          max_score: number
          quiz_id: string
          score: number
          time_spent_seconds: number | null
          user_id: string
        }
        Insert: {
          answers: Json
          completed_at?: string | null
          id?: string
          max_score: number
          quiz_id: string
          score: number
          time_spent_seconds?: number | null
          user_id: string
        }
        Update: {
          answers?: Json
          completed_at?: string | null
          id?: string
          max_score?: number
          quiz_id?: string
          score?: number
          time_spent_seconds?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "study_quizzes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliation_runs: {
        Row: {
          created_at: string
          cycles_drift: number
          cycles_ok: number
          details: Json
          id: string
          period: string | null
          run_at: string
          status: string
          total_drift: number
          wallets_drift: number
          wallets_ok: number
        }
        Insert: {
          created_at?: string
          cycles_drift?: number
          cycles_ok?: number
          details?: Json
          id?: string
          period?: string | null
          run_at?: string
          status: string
          total_drift?: number
          wallets_drift?: number
          wallets_ok?: number
        }
        Update: {
          created_at?: string
          cycles_drift?: number
          cycles_ok?: number
          details?: Json
          id?: string
          period?: string | null
          run_at?: string
          status?: string
          total_drift?: number
          wallets_drift?: number
          wallets_ok?: number
        }
        Relationships: []
      }
      referral_commissions: {
        Row: {
          reversed_amount: number
          refunded_purchase_amount: number
          disputed_purchase_amount: number
          commission_amount: number
          commission_rate: number
          conversion_id: string
          created_at: string | null
          id: string
          paid_at: string | null
          purchase_amount: number
          purchase_type: string
          referred_user_id: string
          referrer_id: string
          status: string | null
          stripe_charge_id: string | null
        }
        Insert: {
          reversed_amount?: number
          refunded_purchase_amount?: number
          disputed_purchase_amount?: number
          commission_amount: number
          commission_rate: number
          conversion_id: string
          created_at?: string | null
          id?: string
          paid_at?: string | null
          purchase_amount: number
          purchase_type: string
          referred_user_id: string
          referrer_id: string
          status?: string | null
          stripe_charge_id?: string | null
        }
        Update: {
          reversed_amount?: number
          refunded_purchase_amount?: number
          disputed_purchase_amount?: number
          commission_amount?: number
          commission_rate?: number
          conversion_id?: string
          created_at?: string | null
          id?: string
          paid_at?: string | null
          purchase_amount?: number
          purchase_type?: string
          referred_user_id?: string
          referrer_id?: string
          status?: string | null
          stripe_charge_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_commissions_conversion_id_fkey"
            columns: ["conversion_id"]
            isOneToOne: false
            referencedRelation: "referral_conversions"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_conversions: {
        Row: {
          commission_paid: boolean | null
          converted_at: string | null
          created_at: string | null
          first_purchase_at: string | null
          id: string
          referral_code: string
          referred_user_id: string
          referrer_id: string
        }
        Insert: {
          commission_paid?: boolean | null
          converted_at?: string | null
          created_at?: string | null
          first_purchase_at?: string | null
          id?: string
          referral_code: string
          referred_user_id: string
          referrer_id: string
        }
        Update: {
          commission_paid?: boolean | null
          converted_at?: string | null
          created_at?: string | null
          first_purchase_at?: string | null
          id?: string
          referral_code?: string
          referred_user_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      referral_links: {
        Row: {
          created_at: string | null
          id: string
          referral_code: string
          total_clicks: number | null
          total_conversions: number | null
          total_purchases: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          referral_code: string
          total_clicks?: number | null
          total_conversions?: number | null
          total_purchases?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          referral_code?: string
          total_clicks?: number | null
          total_conversions?: number | null
          total_purchases?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      revenue_entries: {
        Row: {
          affiliate_amount: number
          amount: number
          chargeback_amount: number
          classfy_amount: number
          confirmed_at: string | null
          created_at: string
          creator_amount: number
          gross_amount: number
          id: string
          is_pool_eligible: boolean
          metadata: Json | null
          net_eligible_amount: number
          payment_fee_amount: number
          refund_amount: number
          revenue_type: string
          source_id: string | null
          status: string
          tax_amount: number
          user_id: string | null
          year_month: string
        }
        Insert: {
          affiliate_amount?: number
          amount?: number
          chargeback_amount?: number
          classfy_amount?: number
          confirmed_at?: string | null
          created_at?: string
          creator_amount?: number
          gross_amount?: number
          id?: string
          is_pool_eligible?: boolean
          metadata?: Json | null
          net_eligible_amount?: number
          payment_fee_amount?: number
          refund_amount?: number
          revenue_type: string
          source_id?: string | null
          status?: string
          tax_amount?: number
          user_id?: string | null
          year_month: string
        }
        Update: {
          affiliate_amount?: number
          amount?: number
          chargeback_amount?: number
          classfy_amount?: number
          confirmed_at?: string | null
          created_at?: string
          creator_amount?: number
          gross_amount?: number
          id?: string
          is_pool_eligible?: boolean
          metadata?: Json | null
          net_eligible_amount?: number
          payment_fee_amount?: number
          refund_amount?: number
          revenue_type?: string
          source_id?: string | null
          status?: string
          tax_amount?: number
          user_id?: string | null
          year_month?: string
        }
        Relationships: []
      }
      revenue_reversals: {
        Row: {
          classfy_amount: number
          created_at: string
          gross_amount: number
          id: string
          revenue_entry_id: string
          reversal_type: string
          stripe_event_id: string
        }
        Insert: {
          classfy_amount: number
          created_at?: string
          gross_amount: number
          id?: string
          revenue_entry_id: string
          reversal_type: string
          stripe_event_id: string
        }
        Update: {
          classfy_amount?: number
          created_at?: string
          gross_amount?: number
          id?: string
          revenue_entry_id?: string
          reversal_type?: string
          stripe_event_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_reversals_revenue_entry_id_fkey"
            columns: ["revenue_entry_id"]
            isOneToOne: false
            referencedRelation: "revenue_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_action_tracking: {
        Row: {
          action_key: string
          content_id: string | null
          created_at: string | null
          id: string
          metadata: Json | null
          user_id: string
        }
        Insert: {
          action_key: string
          content_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          action_key?: string
          content_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_action_tracking_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_actions_config: {
        Row: {
          action_key: string
          active: boolean
          canonical_name: string | null
          created_at: string
          daily_limit: number | null
          dedupe_scope: string
          description: string | null
          id: string
          monthly_creator_limit: number | null
          points_creator: number
          points_user: number
          requires_evidence: boolean
          updated_at: string
          value_creator: number
          value_user: number
        }
        Insert: {
          action_key: string
          active?: boolean
          canonical_name?: string | null
          created_at?: string
          daily_limit?: number | null
          dedupe_scope?: string
          description?: string | null
          id?: string
          monthly_creator_limit?: number | null
          points_creator?: number
          points_user?: number
          requires_evidence?: boolean
          updated_at?: string
          value_creator?: number
          value_user?: number
        }
        Update: {
          action_key?: string
          active?: boolean
          canonical_name?: string | null
          created_at?: string
          daily_limit?: number | null
          dedupe_scope?: string
          description?: string | null
          id?: string
          monthly_creator_limit?: number | null
          points_creator?: number
          points_user?: number
          requires_evidence?: boolean
          updated_at?: string
          value_creator?: number
          value_user?: number
        }
        Relationships: []
      }
      reward_event_reversals: {
        Row: {
          action_key: string
          affected_user_id: string
          created_at: string
          event_snapshot: Json
          id: string
          initiated_by: string
          original_reward_event_id: string
          reason: string
        }
        Insert: {
          action_key: string
          affected_user_id: string
          created_at?: string
          event_snapshot: Json
          id?: string
          initiated_by: string
          original_reward_event_id: string
          reason: string
        }
        Update: {
          action_key?: string
          affected_user_id?: string
          created_at?: string
          event_snapshot?: Json
          id?: string
          initiated_by?: string
          original_reward_event_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_event_reversals_affected_user_id_fkey"
            columns: ["affected_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_event_reversals_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_events: {
        Row: {
          action_key: string
          can_withdraw_at: string | null
          content_id: string | null
          created_at: string
          cycle_id: string | null
          cycle_points: number
          id: string
          metadata: Json | null
          performance_points: number | null
          point_type: string
          points: number
          related_user_id: string | null
          user_id: string
          value: number
        }
        Insert: {
          action_key: string
          can_withdraw_at?: string | null
          content_id?: string | null
          created_at?: string
          cycle_id?: string | null
          cycle_points?: number
          id?: string
          metadata?: Json | null
          performance_points?: number | null
          point_type?: string
          points?: number
          related_user_id?: string | null
          user_id: string
          value?: number
        }
        Update: {
          action_key?: string
          can_withdraw_at?: string | null
          content_id?: string | null
          created_at?: string
          cycle_id?: string | null
          cycle_points?: number
          id?: string
          metadata?: Json | null
          performance_points?: number | null
          point_type?: string
          points?: number
          related_user_id?: string | null
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "reward_events_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_events_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "economic_cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_contents: {
        Row: {
          content_id: string | null
          course_id: string | null
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          content_id?: string | null
          course_id?: string | null
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_contents_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_contents_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_contents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events_processed: {
        Row: {
          event_id: string
          event_type: string
          processed_at: string
        }
        Insert: {
          event_id: string
          event_type: string
          processed_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          processed_at?: string
        }
        Relationships: []
      }
      studies: {
        Row: {
          created_at: string
          description: string | null
          id: string
          last_activity_at: string
          main_topic: string | null
          message_count: number | null
          plan_at_creation: Database["public"]["Enums"]["plan_type"]
          status: string
          title: string
          topic_deviations_count: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          last_activity_at?: string
          main_topic?: string | null
          message_count?: number | null
          plan_at_creation?: Database["public"]["Enums"]["plan_type"]
          status?: string
          title: string
          topic_deviations_count?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          last_activity_at?: string
          main_topic?: string | null
          message_count?: number | null
          plan_at_creation?: Database["public"]["Enums"]["plan_type"]
          status?: string
          title?: string
          topic_deviations_count?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      study_ai_events: {
        Row: {
          assistant_message_id: string | null
          created_at: string
          event_key: string
          id: string
          payload: Json
          study_id: string
          user_id: string
        }
        Insert: {
          assistant_message_id?: string | null
          created_at?: string
          event_key: string
          id?: string
          payload?: Json
          study_id: string
          user_id: string
        }
        Update: {
          assistant_message_id?: string | null
          created_at?: string
          event_key?: string
          id?: string
          payload?: Json
          study_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_ai_events_assistant_message_id_fkey"
            columns: ["assistant_message_id"]
            isOneToOne: false
            referencedRelation: "study_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_ai_events_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
        ]
      }
      study_ai_state: {
        Row: {
          active_mode: string
          celebration_count: number
          created_at: string
          current_focus: string | null
          last_active_content_id: string | null
          last_celebration: string | null
          last_checkpoint_at: string | null
          last_quiz_score: number | null
          last_quiz_total: number | null
          last_video_timestamp_seconds: number | null
          learner_level: string
          learning_style: string
          live_plan_steps: string[]
          mastered_topics: string[]
          next_best_action: string | null
          open_questions: string[]
          session_summary: string | null
          study_id: string
          updated_at: string
          user_goal: string | null
          weak_topics: string[]
        }
        Insert: {
          active_mode?: string
          celebration_count?: number
          created_at?: string
          current_focus?: string | null
          last_active_content_id?: string | null
          last_celebration?: string | null
          last_checkpoint_at?: string | null
          last_quiz_score?: number | null
          last_quiz_total?: number | null
          last_video_timestamp_seconds?: number | null
          learner_level?: string
          learning_style?: string
          live_plan_steps?: string[]
          mastered_topics?: string[]
          next_best_action?: string | null
          open_questions?: string[]
          session_summary?: string | null
          study_id: string
          updated_at?: string
          user_goal?: string | null
          weak_topics?: string[]
        }
        Update: {
          active_mode?: string
          celebration_count?: number
          created_at?: string
          current_focus?: string | null
          last_active_content_id?: string | null
          last_celebration?: string | null
          last_checkpoint_at?: string | null
          last_quiz_score?: number | null
          last_quiz_total?: number | null
          last_video_timestamp_seconds?: number | null
          learner_level?: string
          learning_style?: string
          live_plan_steps?: string[]
          mastered_topics?: string[]
          next_best_action?: string | null
          open_questions?: string[]
          session_summary?: string | null
          study_id?: string
          updated_at?: string
          user_goal?: string | null
          weak_topics?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "study_ai_state_last_active_content_id_fkey"
            columns: ["last_active_content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_ai_state_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: true
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
        ]
      }
      study_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          metadata: Json
          related_contents: Json | null
          role: string
          study_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          metadata?: Json
          related_contents?: Json | null
          role: string
          study_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          metadata?: Json
          related_contents?: Json | null
          role?: string
          study_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_messages_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
        ]
      }
      study_notes: {
        Row: {
          content_id: string | null
          created_at: string | null
          id: string
          lesson_id: string | null
          note_text: string
          study_id: string | null
          timestamp_seconds: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content_id?: string | null
          created_at?: string | null
          id?: string
          lesson_id?: string | null
          note_text: string
          study_id?: string | null
          timestamp_seconds?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content_id?: string | null
          created_at?: string | null
          id?: string
          lesson_id?: string | null
          note_text?: string
          study_id?: string | null
          timestamp_seconds?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_notes_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_notes_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_notes_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
        ]
      }
      study_playlists: {
        Row: {
          created_at: string
          id: string
          message_id: string
          study_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          study_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          study_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_playlists_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "study_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_playlists_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_playlists_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_quizzes: {
        Row: {
          content_id: string | null
          created_at: string | null
          id: string
          metadata: Json | null
          questions: Json
          study_id: string
        }
        Insert: {
          content_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          questions: Json
          study_id: string
        }
        Update: {
          content_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          questions?: Json
          study_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_quizzes_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_quizzes_study_id_fkey"
            columns: ["study_id"]
            isOneToOne: false
            referencedRelation: "studies"
            referencedColumns: ["id"]
          },
        ]
      }
      system_config: {
        Row: {
          config_key: string
          config_value: Json
          created_at: string | null
          description: string | null
          id: string
          updated_at: string | null
        }
        Insert: {
          config_key: string
          config_value: Json
          created_at?: string | null
          description?: string | null
          id?: string
          updated_at?: string | null
        }
        Update: {
          config_key?: string
          config_value?: Json
          created_at?: string | null
          description?: string | null
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      transcriptions: {
        Row: {
          content_id: string
          created_at: string | null
          id: string
          language: string | null
          text: string
          updated_at: string | null
        }
        Insert: {
          content_id: string
          created_at?: string | null
          id?: string
          language?: string | null
          text: string
          updated_at?: string | null
        }
        Update: {
          content_id?: string
          created_at?: string | null
          id?: string
          language?: string | null
          text?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transcriptions_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: true
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_awards: {
        Row: {
          award_id: string
          earned_at: string
          id: string
          user_id: string
        }
        Insert: {
          award_id: string
          earned_at?: string
          id?: string
          user_id: string
        }
        Update: {
          award_id?: string
          earned_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_awards_award_id_fkey"
            columns: ["award_id"]
            isOneToOne: false
            referencedRelation: "awards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_awards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          earned_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          badge_id: string
          earned_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_levels: {
        Row: {
          created_at: string | null
          current_level: number | null
          id: string
          total_points: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_level?: number | null
          id?: string
          total_points?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_level?: number | null
          id?: string
          total_points?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_levels_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_login_streaks: {
        Row: {
          created_at: string | null
          current_streak: number | null
          id: string
          last_login_date: string | null
          longest_streak: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_streak?: number | null
          id?: string
          last_login_date?: string | null
          longest_streak?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_streak?: number | null
          id?: string
          last_login_date?: string | null
          longest_streak?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_progress: {
        Row: {
          completed: boolean | null
          completed_at: string | null
          content_id: string
          created_at: string
          id: string
          last_position_seconds: number | null
          progress_percent: number
          updated_at: string
          user_id: string
          watched_seconds: number
        }
        Insert: {
          completed?: boolean | null
          completed_at?: string | null
          content_id: string
          created_at?: string
          id?: string
          last_position_seconds?: number | null
          progress_percent?: number
          updated_at?: string
          user_id: string
          watched_seconds?: number
        }
        Update: {
          completed?: boolean | null
          completed_at?: string | null
          content_id?: string
          created_at?: string
          id?: string
          last_position_seconds?: number | null
          progress_percent?: number
          updated_at?: string
          user_id?: string
          watched_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_progress_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_processing_jobs: {
        Row: {
          completed_at: string | null
          compressed_path: string | null
          compressed_size: number | null
          compression_ratio: number | null
          course_id: string | null
          created_at: string
          error_message: string | null
          file_size: number | null
          id: string
          lesson_id: string | null
          metadata: Json | null
          original_path: string
          started_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          compressed_path?: string | null
          compressed_size?: number | null
          compression_ratio?: number | null
          course_id?: string | null
          created_at?: string
          error_message?: string | null
          file_size?: number | null
          id?: string
          lesson_id?: string | null
          metadata?: Json | null
          original_path: string
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          compressed_path?: string | null
          compressed_size?: number | null
          compression_ratio?: number | null
          course_id?: string | null
          created_at?: string
          error_message?: string | null
          file_size?: number | null
          id?: string
          lesson_id?: string | null
          metadata?: Json | null
          original_path?: string
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_processing_jobs_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_processing_jobs_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_processing_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      classfy_invoices: {
        Row: { paid_at: string; gross_cents: number; period_end: string; subscription_id: string }
        Insert: never
        Update: never
        Relationships: []
      }
      classfy_memberships: {
        Row: {
          subscriber_id: string
          subscription_id: string
          checkout_id: string
          plan: string
          period: string
          paid_until: string
          canceled_at: string | null
          superseded_at: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      classfy_identity_checks: {
        Row: { user_id: string; verified_at: string; revoked_at: string | null; verification_reference: string }
        Insert: never
        Update: never
        Relationships: []
      }
      classfy_point_awards: {
        Row: { user_id: string; category: string; evidence: string; awarded_at: string; year_month: string; points: number }
        Insert: never
        Update: never
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          followers_range: string | null
          id: string
          name: string
          niche: string | null
          pitch: string | null
          social_url: string | null
          type: string
        }
        Insert: {
          created_at?: string
          email: string
          followers_range?: string | null
          id?: string
          name: string
          niche?: string | null
          pitch?: string | null
          social_url?: string | null
          type: string
        }
        Update: {
          created_at?: string
          email?: string
          followers_range?: string | null
          id?: string
          name?: string
          niche?: string | null
          pitch?: string | null
          social_url?: string | null
          type?: string
        }
        Relationships: []
      }
      wallet_pending: {
        Row: {
          amount: number
          created_at: string
          cycle_id: string | null
          id: string
          idempotency_key: string | null
          mature_at: string
          matured_at: string | null
          metadata: Json
          purchase_id: string | null
          reversed_amount: number
          source_type: string
          status: string
          transaction_id: string | null
          user_id: string
          wallet_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          cycle_id?: string | null
          id?: string
          idempotency_key?: string | null
          mature_at: string
          matured_at?: string | null
          metadata?: Json
          purchase_id?: string | null
          reversed_amount?: number
          source_type: string
          status?: string
          transaction_id?: string | null
          user_id: string
          wallet_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          cycle_id?: string | null
          id?: string
          idempotency_key?: string | null
          mature_at?: string
          matured_at?: string | null
          metadata?: Json
          purchase_id?: string | null
          reversed_amount?: number
          source_type?: string
          status?: string
          transaction_id?: string | null
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_pending_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "economic_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_pending_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchased_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_pending_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_pending_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_ledger"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_pending_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          action_id: string | null
          admin_id: string | null
          amount: number
          commission_id: string | null
          created_at: string
          cycle_id: string | null
          description: string | null
          direction: string | null
          id: string
          idempotency_key: string | null
          metadata: Json
          purchase_id: string | null
          status: string
          stripe_event_id: string | null
          type: string
          wallet_id: string
          withdraw_request_id: string | null
        }
        Insert: {
          action_id?: string | null
          admin_id?: string | null
          amount: number
          commission_id?: string | null
          created_at?: string
          cycle_id?: string | null
          description?: string | null
          direction?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json
          purchase_id?: string | null
          status?: string
          stripe_event_id?: string | null
          type: string
          wallet_id: string
          withdraw_request_id?: string | null
        }
        Update: {
          action_id?: string | null
          admin_id?: string | null
          amount?: number
          commission_id?: string | null
          created_at?: string
          cycle_id?: string | null
          description?: string | null
          direction?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json
          purchase_id?: string | null
          status?: string
          stripe_event_id?: string | null
          type?: string
          wallet_id?: string
          withdraw_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "referral_commissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "economic_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchased_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_ledger"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_withdraw_request_id_fkey"
            columns: ["withdraw_request_id"]
            isOneToOne: false
            referencedRelation: "withdraw_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          id: string
          pending_balance: number
          reserved_balance: number
          total_earned: number
          total_withdrawn: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          pending_balance?: number
          reserved_balance?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          pending_balance?: number
          reserved_balance?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      withdraw_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          pix_key: string
          status: Database["public"]["Enums"]["withdraw_status"]
          user_id: string
          wallet_id: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          pix_key: string
          status?: Database["public"]["Enums"]["withdraw_status"]
          user_id: string
          wallet_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          pix_key?: string
          status?: Database["public"]["Enums"]["withdraw_status"]
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdraw_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdraw_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "withdraw_requests_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_ledger"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "withdraw_requests_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      classfy_wallet_points: {
        Row: { user_id: string | null; category: string | null; evidence: string | null; awarded_at: string | null; year_month: string | null; points: number | null }
        Relationships: []
      }
      classfy_creator_monthly_report: {
        Row: {
          creator_id: string | null
          year_month: string | null
          kind: string | null
          events: number | null
          base_cents: number | null
          creator_cents: number | null
        }
        Relationships: []
      }
      v_wallet_ledger: {
        Row: {
          balance_from_ledger: number | null
          balance_stored: number | null
          credit_count: number | null
          debit_count: number | null
          drift: number | null
          last_tx_at: string | null
          total_credited: number | null
          total_debited: number | null
          tx_count: number | null
          user_id: string | null
          wallet_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_active_plans: { Args: Record<PropertyKey, never>; Returns: { user_id: string; plan: string }[] }
      studio_set_access: {
        Args: { p_id: string; p_kind: string; p_access: string }
        Returns: string
      }
      classfy_valid_referral: { Args: { p_code: string }; Returns: boolean }
      classfy_creator_plan_report: {
        Args: Record<PropertyKey, never>
        Returns: { year_month: string; plan: string; creator_cents: number }[]
      }
      classfy_visible_badges: { Args: { p_user: string }; Returns: string[] }
      classfy_my_devices: {
        Args: { p_key: string; p_register?: boolean; p_remove?: string }
        Returns: Json
      }
      classfy_my_access: { Args: { p_item: string }; Returns: boolean }
      classfy_base_award: { Args: Record<string, never>; Returns: number }
      classfy_prize: { Args: { p_user: string; p_reference: string }; Returns: number }
      classfy_checkout: {
        Args: { p_plan: string; p_period: string; p_installments: number; p_code?: string; p_click?: string; p_clicked_at?: string }
        Returns: { id: string; price_cents: number }
      }
      classfy_review_creator: { Args: { p_request: string; p_modality: string; p_reason: string }; Returns: Json }
      classfy_approve_piece: { Args: { p_piece: string; p_kind: string }; Returns: Json }
      get_referral_program_terms_v1: { Args: Record<PropertyKey, never>; Returns: Json }
      abandon_media_asset: {
        Args: { p_media_asset_id: string }
        Returns: undefined
      }
      adjust_wallet_v1: {
        Args: { p_amount: number; p_reason: string; p_user_id: string }
        Returns: Json
      }
      admin_update_user_access_v1: {
        Args: {
          p_plan: Database["public"]["Enums"]["plan_type"]
          p_plan_expires_at: string
          p_reason: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: Json
      }
      approve_content_v1: {
        Args: { p_item_id: string; p_item_type: string; p_reason: string }
        Returns: Json
      }
      approve_publication_submission_v1: {
        Args: { p_reason: string; p_submission_id: string }
        Returns: Json
      }
      approve_withdrawal: {
        Args: {
          p_admin_id: string
          p_admin_notes?: string
          p_request_id: string
        }
        Returns: Json
      }
      batch_evaluate_qualifications: {
        Args: { p_cycle_id: string }
        Returns: number
      }
      batch_mature_pending: { Args: never; Returns: Json }
      calculate_eligible_revenue_v1: {
        Args: { p_year_month: string }
        Returns: Json
      }
      carryover_cycle_points: {
        Args: {
          p_from_cycle_id: string
          p_min_payout: number
          p_to_cycle_id: string
        }
        Returns: number
      }
      check_can_message: { Args: { target_user_id: string }; Returns: string }
      claim_creator_milestone_v1: {
        Args: { p_milestone_id: string }
        Returns: Json
      }
      close_economic_cycle_v1: { Args: { p_year_month: string }; Returns: Json }
      commit_reward_award: {
        Args: {
          p_actor_event: Json
          p_creator_event?: Json
          p_cycle_id: string
          p_tracking_action_key: string
          p_tracking_content_id: string
          p_tracking_metadata: Json
          p_tracking_user_id: string
        }
        Returns: Json
      }
      count_active_studies: { Args: { p_user_id: string }; Returns: number }
      create_or_get_conversation: {
        Args: { p_user1_id: string; p_user2_id: string }
        Returns: string
      }
      delete_conversation_for_user: {
        Args: { p_conversation_id: string; p_user_id: string }
        Returns: undefined
      }
      delete_own_content_history_v1: {
        Args: { p_view_id?: string }
        Returns: Json
      }
      discard_publication_draft: {
        Args: { p_draft_id: string }
        Returns: undefined
      }
      distribute_cycle_payout: {
        Args: {
          p_amount: number
          p_cycle_id: string
          p_total_pp: number
          p_user_id: string
          p_user_pp: number
          p_year_month: string
        }
        Returns: undefined
      }
      evaluate_creator_milestones_v1: {
        Args: { p_creator_id: string; p_types?: string[] }
        Returns: Json
      }
      evaluate_pool_qualification: {
        Args: { p_cycle_id: string; p_user_id: string }
        Returns: Json
      }
      expire_subscription_entitlements_v1: { Args: never; Returns: number }
      get_consistency_multiplier: {
        Args: { p_active_days: number }
        Returns: number
      }
      get_daily_tracking_key: {
        Args: { p_action_key: string }
        Returns: string
      }
      get_economic_cycle_preview_v1: {
        Args: { p_year_month: string }
        Returns: Json
      }
      get_economic_v1_settings: { Args: never; Returns: Json }
      get_growth_checkpoint_status_v1: { Args: never; Returns: Json }
      get_or_create_current_cycle: { Args: never; Returns: string }
      get_or_create_referral_link: {
        Args: { p_user_id: string }
        Returns: string
      }
      get_public_home_catalog: { Args: never; Returns: Json }
      get_public_home_lives: {
        Args: never
        Returns: {
          id: string
          title: string
          description: string | null
          thumbnail_url: string | null
          started_at: string
          viewer_count: number
          creator_name: string
          creator_avatar_url: string | null
        }[]
      }
      get_public_profile: {
        Args: { profile_id: string }
        Returns: {
          avatar_url: string
          bio: string
          cover_image_url: string
          created_at: string
          creator_bio: string
          creator_channel_name: string
          creator_status: Database["public"]["Enums"]["creator_status"]
          display_name: string
          id: string
          updated_at: string
        }[]
      }
      get_public_shorts_v1: {
        Args: { p_limit?: number; p_offset?: number; p_short_id?: string }
        Returns: {
          bunny_hls_url: string
          bunny_library_id: string
          bunny_video_id: string
          creator: Json
          creator_id: string
          description: string
          duration_seconds: number
          file_url: string
          id: string
          likes_count: number
          media_asset_id: string
          price: number
          thumbnail_url: string
          title: string
          video_provider: string
          video_url: string
          views_count: number
          visibility: Database["public"]["Enums"]["content_visibility"]
        }[]
      }
      get_study_limits: {
        Args: { p_plan: Database["public"]["Enums"]["plan_type"] }
        Returns: Json
      }
      get_user_active_days: {
        Args: { p_cycle_start: string; p_user_id: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_content_view: {
        Args: { p_content_id: string; p_user_id: string }
        Returns: Json
      }
      increment_course_view: {
        Args: { p_course_id: string; p_user_id: string }
        Returns: Json
      }
      increment_cycle_user_points: {
        Args: { p_cycle_id: string; p_points: number; p_user_id: string }
        Returns: undefined
      }
      increment_public_short_view_v1: {
        Args: { p_content_id: string; p_viewer_token: string }
        Returns: Json
      }
      increment_wallet: {
        Args: {
          p_amount: number
          p_commission_id?: string
          p_cycle_id?: string
          p_description?: string
          p_idempotency_key?: string
          p_stripe_event_id?: string
          p_tx_type: string
          p_user_id: string
        }
        Returns: Json
      }
      increment_wallet_balance: {
        Args: { p_amount: number; p_user_id: string }
        Returns: undefined
      }
      is_admin: { Args: never; Returns: boolean }
      is_content_boosted: { Args: { p_content_id: string }; Returns: boolean }
      is_conversation_participant: {
        Args: { p_conversation_id: string; p_user_id: string }
        Returns: boolean
      }
      mark_withdrawal_paid: {
        Args: { p_admin_notes: string; p_reason: string; p_request_id: string }
        Returns: Json
      }
      process_referral_commission_v1: {
        Args: {
          p_conversion_id: string
          p_purchase_amount: number
          p_purchase_type: string
          p_stripe_charge_id: string
        }
        Returns: Json
      }
      record_app_log: {
        Args: {
          p_context?: Json
          p_event: string
          p_level: string
          p_message?: string
          p_metadata?: Json
          p_request_id?: string
          p_session_id?: string
          p_source: string
        }
        Returns: string
      }
      record_content_progress_v1: {
        Args: {
          p_content_id: string
          p_last_position_seconds: number
          p_watched_delta: number
        }
        Returns: Json
      }
      record_content_progress_v2: {
        Args: {
          p_content_id: string
          p_is_ended?: boolean
          p_last_position_seconds: number
          p_session_id: string
          p_session_watched_seconds: number
        }
        Returns: Json
      }
      record_content_sale_v1: {
        Args: {
          p_checkout_session_id: string
          p_content_id: string
          p_discount_applied: number
          p_gross_amount: number
          p_payment_fee_amount?: number
          p_payment_intent_id: string
          p_tax_amount?: number
          p_user_id: string
        }
        Returns: Json
      }
      record_course_lesson_progress_v1: {
        Args: {
          p_last_position_seconds: number
          p_lesson_id: string
          p_progress_percent: number
          p_watched_seconds: number
        }
        Returns: Json
      }
      record_growth_checkpoint_v1: {
        Args: { p_reason: string; p_threshold: number }
        Returns: Json
      }
      record_login_streak_v1: { Args: { p_user_id: string }; Returns: Json }
      record_manual_eligible_revenue_v1: {
        Args: { p_amount: number; p_description: string; p_reason: string }
        Returns: {
          affiliate_amount: number
          amount: number
          chargeback_amount: number
          classfy_amount: number
          confirmed_at: string | null
          created_at: string
          creator_amount: number
          gross_amount: number
          id: string
          is_pool_eligible: boolean
          metadata: Json | null
          net_eligible_amount: number
          payment_fee_amount: number
          refund_amount: number
          revenue_type: string
          source_id: string | null
          status: string
          tax_amount: number
          user_id: string | null
          year_month: string
        }
        SetofOptions: {
          from: "*"
          to: "revenue_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_revenue_entry_v1: {
        Args: {
          p_creator_amount?: number
          p_gross_amount: number
          p_is_pool_eligible: boolean
          p_metadata: Json
          p_payment_fee_amount?: number
          p_revenue_type: string
          p_source_id: string
          p_tax_amount?: number
          p_user_id: string
        }
        Returns: {
          affiliate_amount: number
          amount: number
          chargeback_amount: number
          classfy_amount: number
          confirmed_at: string | null
          created_at: string
          creator_amount: number
          gross_amount: number
          id: string
          is_pool_eligible: boolean
          metadata: Json | null
          net_eligible_amount: number
          payment_fee_amount: number
          refund_amount: number
          revenue_type: string
          source_id: string | null
          status: string
          tax_amount: number
          user_id: string | null
          year_month: string
        }
        SetofOptions: {
          from: "*"
          to: "revenue_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_content_v1: {
        Args: { p_item_id: string; p_item_type: string; p_reason: string }
        Returns: Json
      }
      reject_publication_submission_v1: {
        Args: { p_reason: string; p_submission_id: string }
        Returns: Json
      }
      reject_withdrawal_v1: {
        Args: { p_admin_notes: string; p_reason: string; p_request_id: string }
        Returns: Json
      }
      replace_course_structure_v2: {
        Args: { p_course_id: string; p_payload: Json }
        Returns: undefined
      }
      request_withdrawal: {
        Args: { p_amount: number; p_pix_key: string }
        Returns: Json
      }
      respond_message_request: {
        Args: { p_approved: boolean; p_conversation_id: string }
        Returns: undefined
      }
      reverse_content_sale_v1: {
        Args: {
          p_payment_intent_id: string
          p_reversal_type: string
          p_reversed_gross_amount: number
          p_stripe_event_id: string
        }
        Returns: Json
      }
      reverse_revenue_entry_v1: {
        Args: {
          p_reversal_type: string
          p_reversed_gross_amount: number
          p_source_id: string
          p_stripe_event_id: string
        }
        Returns: Json
      }
      reverse_reward_award: {
        Args: { p_action_key: string; p_content_id: string; p_user_id: string }
        Returns: Json
      }
      review_creator_request_v1: {
        Args: { p_approved: boolean; p_reason: string; p_request_id: string }
        Returns: Json
      }
      run_reconciliation: { Args: { p_period?: string }; Returns: Json }
      run_reconciliation_v1: { Args: { p_period?: string }; Returns: Json }
      save_publication_draft: {
        Args: {
          p_draft_key: string
          p_kind: string
          p_payload: Json
          p_source_id?: string
          p_source_type?: string
        }
        Returns: {
          created_at: string
          draft_key: string
          id: string
          kind: string
          owner_id: string
          payload: Json
          revision: number
          source_id: string | null
          source_type: string | null
          state: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "publication_drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      search_platform_content: {
        Args: { p_exclude_id?: string; p_limit?: number; p_query: string }
        Returns: {
          content_type: string
          description: string
          item_id: string
          item_type: string
          rank: number
          tags: string[]
          thumbnail_url: string
          title: string
          total_duration_seconds: number
          total_lessons: number
          transcription_snippet: string
          visibility: string
        }[]
      }
      submit_course_publication: { Args: { p_draft_id: string }; Returns: Json }
      submit_standalone_publication: {
        Args: { p_draft_id: string }
        Returns: Json
      }
      sync_subscription_state_v1: {
        Args: {
          p_customer_id: string
          p_event_created_at?: string
          p_pending_effective_at?: string
          p_pending_plan?: Database["public"]["Enums"]["plan_type"]
          p_period_end: string
          p_plan: Database["public"]["Enums"]["plan_type"]
          p_status: string
          p_subscription_id: string
          p_user_id: string
        }
        Returns: Json
      }
      update_creator_milestone_v1: {
        Args: {
          p_active: boolean
          p_description: string
          p_milestone_id: string
          p_reason: string
          p_reward_enabled: boolean
          p_reward_points: number
          p_title: string
        }
        Returns: {
          active: boolean
          badge_id: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          milestone_type: string
          milestone_value: number
          order_index: number
          reward_enabled: boolean
          reward_points: number
          rewards_started_at: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "creator_milestones"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_economic_v1_settings: {
        Args: { p_reason: string; p_value: Json }
        Returns: Json
      }
      update_reward_action_config_v1: {
        Args: {
          p_action_key: string
          p_active: boolean
          p_daily_limit: number
          p_description: string
          p_monthly_creator_limit: number
          p_points_creator: number
          p_points_user: number
          p_reason: string
        }
        Returns: {
          action_key: string
          active: boolean
          canonical_name: string | null
          created_at: string
          daily_limit: number | null
          dedupe_scope: string
          description: string | null
          id: string
          monthly_creator_limit: number | null
          points_creator: number
          points_user: number
          requires_evidence: boolean
          updated_at: string
          value_creator: number
          value_user: number
        }
        SetofOptions: {
          from: "*"
          to: "reward_actions_config"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      uuid_generate_v1: { Args: never; Returns: string }
      uuid_generate_v1mc: { Args: never; Returns: string }
      uuid_generate_v3: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_generate_v4: { Args: never; Returns: string }
      uuid_generate_v5: {
        Args: { name: string; namespace: string }
        Returns: string
      }
      uuid_nil: { Args: never; Returns: string }
      uuid_ns_dns: { Args: never; Returns: string }
      uuid_ns_oid: { Args: never; Returns: string }
      uuid_ns_url: { Args: never; Returns: string }
      uuid_ns_x500: { Args: never; Returns: string }
    }
    Enums: {
      action_type:
        | "VIEW"
        | "LIKE"
        | "SAVE"
        | "FAVORITE"
        | "COMMENT"
        | "WATCH_100"
        | "COURSE_COMPLETE"
        | "IA_INTERACTION"
      app_role: "user" | "creator" | "admin"
      audience_type: "automatic" | "segmented"
      boost_objective: "profile" | "content"
      boost_status:
        | "pending_payment"
        | "active"
        | "paused"
        | "completed"
        | "cancelled"
      content_type: "aula" | "short" | "podcast" | "live"
      content_visibility: "free" | "pro" | "premium" | "paid"
      creator_status: "none" | "pending" | "approved" | "rejected"
      live_message_type: "text" | "gift" | "system" | "pinned"
      live_status: "scheduled" | "waiting" | "live" | "ended" | "cancelled"
      media_asset_status:
        | "created"
        | "uploading"
        | "processing"
        | "ready"
        | "failed"
        | "deleted"
        | "missing"
      media_ingest_mode: "direct_provider" | "master_first"
      plan_type: "free" | "pro" | "premium" | "standard"
      withdraw_status: "pending" | "approved" | "paid" | "rejected"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      action_type: [
        "VIEW",
        "LIKE",
        "SAVE",
        "FAVORITE",
        "COMMENT",
        "WATCH_100",
        "COURSE_COMPLETE",
        "IA_INTERACTION",
      ],
      app_role: ["user", "creator", "admin"],
      audience_type: ["automatic", "segmented"],
      boost_objective: ["profile", "content"],
      boost_status: [
        "pending_payment",
        "active",
        "paused",
        "completed",
        "cancelled",
      ],
      content_type: ["aula", "short", "podcast", "live"],
      content_visibility: ["free", "pro", "premium", "paid"],
      creator_status: ["none", "pending", "approved", "rejected"],
      live_message_type: ["text", "gift", "system", "pinned"],
      live_status: ["scheduled", "waiting", "live", "ended", "cancelled"],
      media_asset_status: [
        "created",
        "uploading",
        "processing",
        "ready",
        "failed",
        "deleted",
        "missing",
      ],
      media_ingest_mode: ["direct_provider", "master_first"],
      plan_type: ["free", "pro", "premium", "standard"],
      withdraw_status: ["pending", "approved", "paid", "rejected"],
    },
  },
} as const
