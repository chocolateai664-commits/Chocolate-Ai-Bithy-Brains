export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      ai_models: {
        Row: {
          context_size: number | null;
          cost_tier: string;
          created_at: string;
          id: string;
          label: string;
          model_id: string;
          priority: number;
          provider: string;
          status: string;
          task_types: string[];
        };
        Insert: {
          context_size?: number | null;
          cost_tier?: string;
          created_at?: string;
          id?: string;
          label: string;
          model_id: string;
          priority?: number;
          provider: string;
          status?: string;
          task_types?: string[];
        };
        Update: {
          context_size?: number | null;
          cost_tier?: string;
          created_at?: string;
          id?: string;
          label?: string;
          model_id?: string;
          priority?: number;
          provider?: string;
          status?: string;
          task_types?: string[];
        };
        Relationships: [];
      };
      ai_requests: {
        Row: {
          citations_invalid: number | null;
          citations_valid: number | null;
          completion_tokens: number;
          conversation_id: string | null;
          created_at: string;
          error: string | null;
          estimated_cost: number;
          id: string;
          intent: string | null;
          latency_ms: number;
          memory_ms: number;
          model_id: string;
          org_id: string | null;
          prompt_tokens: number;
          provider: string;
          rag_candidates: number | null;
          rag_ms: number;
          rag_selected: number | null;
          request_id: string | null;
          success: boolean;
          tools_used: string[];
          user_id: string;
        };
        Insert: {
          citations_invalid?: number | null;
          citations_valid?: number | null;
          completion_tokens?: number;
          conversation_id?: string | null;
          created_at?: string;
          error?: string | null;
          estimated_cost?: number;
          id?: string;
          intent?: string | null;
          latency_ms?: number;
          memory_ms?: number;
          model_id: string;
          org_id?: string | null;
          prompt_tokens?: number;
          provider: string;
          rag_candidates?: number | null;
          rag_ms?: number;
          rag_selected?: number | null;
          request_id?: string | null;
          success?: boolean;
          tools_used?: string[];
          user_id: string;
        };
        Update: {
          citations_invalid?: number | null;
          citations_valid?: number | null;
          completion_tokens?: number;
          conversation_id?: string | null;
          created_at?: string;
          error?: string | null;
          estimated_cost?: number;
          id?: string;
          intent?: string | null;
          latency_ms?: number;
          memory_ms?: number;
          model_id?: string;
          org_id?: string | null;
          prompt_tokens?: number;
          provider?: string;
          rag_candidates?: number | null;
          rag_ms?: number;
          rag_selected?: number | null;
          request_id?: string | null;
          success?: boolean;
          tools_used?: string[];
          user_id?: string;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          created_at: string;
          id: string;
          key_hash: string;
          key_prefix: string;
          last_used_at: string | null;
          name: string;
          org_id: string;
          revoked_at: string | null;
          scopes: string[];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          key_hash: string;
          key_prefix: string;
          last_used_at?: string | null;
          name: string;
          org_id: string;
          revoked_at?: string | null;
          scopes?: string[];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          key_hash?: string;
          key_prefix?: string;
          last_used_at?: string | null;
          name?: string;
          org_id?: string;
          revoked_at?: string | null;
          scopes?: string[];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_keys_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      applications: {
        Row: {
          api_endpoint: string | null;
          capabilities: string[];
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          slug: string;
          status: string;
          tools: string[];
          updated_at: string;
        };
        Insert: {
          api_endpoint?: string | null;
          capabilities?: string[];
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          slug: string;
          status?: string;
          tools?: string[];
          updated_at?: string;
        };
        Update: {
          api_endpoint?: string | null;
          capabilities?: string[];
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          status?: string;
          tools?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          application: string | null;
          created_at: string;
          id: string;
          metadata: Json;
          org_id: string | null;
          request_id: string | null;
          resource: string | null;
          user_id: string | null;
        };
        Insert: {
          action: string;
          application?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          org_id?: string | null;
          request_id?: string | null;
          resource?: string | null;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          application?: string | null;
          created_at?: string;
          id?: string;
          metadata?: Json;
          org_id?: string | null;
          request_id?: string | null;
          resource?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      container_reports: {
        Row: {
          carrier: string | null;
          confidence: number;
          container_number: string;
          created_at: string;
          current_location: string | null;
          destination: string | null;
          estimated_arrival: string | null;
          id: string;
          last_event: string | null;
          last_event_date: string | null;
          origin: string | null;
          raw_json: Json;
          report_id: string;
          request_id: string | null;
          source_timestamp: string | null;
          source_url: string | null;
          status: string;
          tracking_source: string | null;
          user_id: string;
          verified: boolean;
          vessel: string | null;
          voyage: string | null;
        };
        Insert: {
          carrier?: string | null;
          confidence?: number;
          container_number: string;
          created_at?: string;
          current_location?: string | null;
          destination?: string | null;
          estimated_arrival?: string | null;
          id?: string;
          last_event?: string | null;
          last_event_date?: string | null;
          origin?: string | null;
          raw_json?: Json;
          report_id: string;
          request_id?: string | null;
          source_timestamp?: string | null;
          source_url?: string | null;
          status: string;
          tracking_source?: string | null;
          user_id: string;
          verified?: boolean;
          vessel?: string | null;
          voyage?: string | null;
        };
        Update: {
          carrier?: string | null;
          confidence?: number;
          container_number?: string;
          created_at?: string;
          current_location?: string | null;
          destination?: string | null;
          estimated_arrival?: string | null;
          id?: string;
          last_event?: string | null;
          last_event_date?: string | null;
          origin?: string | null;
          raw_json?: Json;
          report_id?: string;
          request_id?: string | null;
          source_timestamp?: string | null;
          source_url?: string | null;
          status?: string;
          tracking_source?: string | null;
          user_id?: string;
          verified?: boolean;
          vessel?: string | null;
          voyage?: string | null;
        };
        Relationships: [];
      };
      conversation_summaries: {
        Row: {
          conversation_id: string;
          created_at: string;
          id: string;
          message_count: number;
          summary: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          conversation_id: string;
          created_at?: string;
          id?: string;
          message_count?: number;
          summary: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          created_at?: string;
          id?: string;
          message_count?: number;
          summary?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_summaries_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          application: string | null;
          created_at: string;
          id: string;
          org_id: string | null;
          title: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          application?: string | null;
          created_at?: string;
          id?: string;
          org_id?: string | null;
          title?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          application?: string | null;
          created_at?: string;
          id?: string;
          org_id?: string | null;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      document_chunks: {
        Row: {
          application: string | null;
          chunk_index: number;
          content: string;
          created_at: string;
          document_id: string;
          embedding: string | null;
          id: string;
          org_id: string | null;
          page_number: number | null;
          section: string | null;
          tsv: unknown;
          user_id: string;
        };
        Insert: {
          application?: string | null;
          chunk_index: number;
          content: string;
          created_at?: string;
          document_id: string;
          embedding?: string | null;
          id?: string;
          org_id?: string | null;
          page_number?: number | null;
          section?: string | null;
          tsv?: unknown;
          user_id: string;
        };
        Update: {
          application?: string | null;
          chunk_index?: number;
          content?: string;
          created_at?: string;
          document_id?: string;
          embedding?: string | null;
          id?: string;
          org_id?: string | null;
          page_number?: number | null;
          section?: string | null;
          tsv?: unknown;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_chunks_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          application: string | null;
          attempts: number;
          byte_size: number | null;
          chunk_count: number;
          content_hash: string | null;
          created_at: string;
          error: string | null;
          file_type: string | null;
          id: string;
          org_id: string | null;
          page_count: number | null;
          source_filename: string | null;
          source_url: string | null;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          application?: string | null;
          attempts?: number;
          byte_size?: number | null;
          chunk_count?: number;
          content_hash?: string | null;
          created_at?: string;
          error?: string | null;
          file_type?: string | null;
          id?: string;
          org_id?: string | null;
          page_count?: number | null;
          source_filename?: string | null;
          source_url?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          application?: string | null;
          attempts?: number;
          byte_size?: number | null;
          chunk_count?: number;
          content_hash?: string | null;
          created_at?: string;
          error?: string | null;
          file_type?: string | null;
          id?: string;
          org_id?: string | null;
          page_count?: number | null;
          source_filename?: string | null;
          source_url?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      memories: {
        Row: {
          application: string | null;
          confidence: number;
          content: string;
          created_at: string;
          embedding: string | null;
          id: string;
          importance: number;
          memory_type: string;
          org_id: string | null;
          project_id: string | null;
          source: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          application?: string | null;
          confidence?: number;
          content: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          importance?: number;
          memory_type?: string;
          org_id?: string | null;
          project_id?: string | null;
          source?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          application?: string | null;
          confidence?: number;
          content?: string;
          created_at?: string;
          embedding?: string | null;
          id?: string;
          importance?: number;
          memory_type?: string;
          org_id?: string | null;
          project_id?: string | null;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          content: string;
          conversation_id: string;
          created_at: string;
          id: string;
          metadata: Json;
          role: string;
          user_id: string;
        };
        Insert: {
          content: string;
          conversation_id: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          role: string;
          user_id: string;
        };
        Update: {
          content?: string;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          id: string;
          org_id: string;
          role: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          org_id: string;
          role?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          org_id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          plan: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          plan?: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          plan?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          amount: number;
          created_at: string;
          credits_purchased: number;
          currency: string;
          id: string;
          plan_code: string | null;
          provider: string;
          reference: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount?: number;
          created_at?: string;
          credits_purchased?: number;
          currency?: string;
          id?: string;
          plan_code?: string | null;
          provider?: string;
          reference: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          credits_purchased?: number;
          currency?: string;
          id?: string;
          plan_code?: string | null;
          provider?: string;
          reference?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      personality_settings: {
        Row: {
          assistant_name: string;
          formality: string;
          language: string;
          response_length: string;
          style: string;
          tone: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          assistant_name?: string;
          formality?: string;
          language?: string;
          response_length?: string;
          style?: string;
          tone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assistant_name?: string;
          formality?: string;
          language?: string;
          response_length?: string;
          style?: string;
          tone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      pricing_plans: {
        Row: {
          amount: number;
          application: string;
          code: string;
          created_at: string;
          credits: number;
          currency: string;
          description: string | null;
          id: string;
          name: string;
          sort_order: number;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount: number;
          application: string;
          code: string;
          created_at?: string;
          credits: number;
          currency?: string;
          description?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          application?: string;
          code?: string;
          created_at?: string;
          credits?: number;
          currency?: string;
          description?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_limit_counters: {
        Row: {
          bucket_key: string;
          count: number;
          created_at: string;
          id: string;
          updated_at: string;
          window_start: string;
        };
        Insert: {
          bucket_key: string;
          count?: number;
          created_at?: string;
          id?: string;
          updated_at?: string;
          window_start: string;
        };
        Update: {
          bucket_key?: string;
          count?: number;
          created_at?: string;
          id?: string;
          updated_at?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      tool_executions: {
        Row: {
          application: string | null;
          conversation_id: string | null;
          created_at: string;
          duration_ms: number;
          error: string | null;
          id: string;
          org_id: string | null;
          request_id: string | null;
          success: boolean;
          tool_slug: string;
          user_id: string;
        };
        Insert: {
          application?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          duration_ms?: number;
          error?: string | null;
          id?: string;
          org_id?: string | null;
          request_id?: string | null;
          success?: boolean;
          tool_slug: string;
          user_id: string;
        };
        Update: {
          application?: string | null;
          conversation_id?: string | null;
          created_at?: string;
          duration_ms?: number;
          error?: string | null;
          id?: string;
          org_id?: string | null;
          request_id?: string | null;
          success?: boolean;
          tool_slug?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      tools: {
        Row: {
          created_at: string;
          description: string | null;
          destructive: boolean;
          id: string;
          name: string;
          parameters: Json;
          permissions: string[];
          slug: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          destructive?: boolean;
          id?: string;
          name: string;
          parameters?: Json;
          permissions?: string[];
          slug: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          destructive?: boolean;
          id?: string;
          name?: string;
          parameters?: Json;
          permissions?: string[];
          slug?: string;
          status?: string;
        };
        Relationships: [];
      };
      tracking_cache: {
        Row: {
          cached_at: string;
          container_number: string;
          expires_at: string;
          id: string;
          payload: Json;
          retrieved_at: string;
          source_timestamp: string | null;
        };
        Insert: {
          cached_at?: string;
          container_number: string;
          expires_at: string;
          id?: string;
          payload: Json;
          retrieved_at?: string;
          source_timestamp?: string | null;
        };
        Update: {
          cached_at?: string;
          container_number?: string;
          expires_at?: string;
          id?: string;
          payload?: Json;
          retrieved_at?: string;
          source_timestamp?: string | null;
        };
        Relationships: [];
      };
      tracking_requests: {
        Row: {
          completed_at: string | null;
          container_number: string;
          created_at: string;
          error_message: string | null;
          id: string;
          report_id: string | null;
          request_id: string | null;
          started_at: string;
          status: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          container_number: string;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          report_id?: string | null;
          request_id?: string | null;
          started_at?: string;
          status?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          container_number?: string;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          report_id?: string | null;
          request_id?: string | null;
          started_at?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      usage_credits: {
        Row: {
          created_at: string;
          free_credits: number;
          id: string;
          paid_credits: number;
          total_used: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          free_credits?: number;
          id?: string;
          paid_credits?: number;
          total_used?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          free_credits?: number;
          id?: string;
          paid_credits?: number;
          total_used?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_payment_credits: {
        Args: {
          _amount: number;
          _credits: number;
          _currency: string;
          _plan_code: string;
          _provider: string;
          _reference: string;
          _user_id: string;
        };
        Returns: {
          applied: boolean;
          paid_credits: number;
        }[];
      };
      consume_rate_limit: {
        Args: { _bucket_key: string; _limit: number; _window_seconds: number };
        Returns: {
          allowed: boolean;
          remaining: number;
          reset_at: string;
        }[];
      };
      consume_tracking_credit: {
        Args: { _user_id: string };
        Returns: {
          consumed: boolean;
          free_credits: number;
          paid_credits: number;
          total_used: number;
        }[];
      };
      create_workspace: {
        Args: { _name: string; _slug?: string | null };
        Returns: {
          created_at: string;
          id: string;
          name: string;
          plan: string;
          role: string;
          slug: string;
        }[];
      };
      ensure_user_credits: {
        Args: { _user_id: string };
        Returns: {
          created_at: string;
          free_credits: number;
          id: string;
          paid_credits: number;
          total_used: number;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "usage_credits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      has_org_role: {
        Args: { _org_id: string; _roles: string[] };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_org_member: {
        Args: { _org_id: string };
        Returns: boolean;
      };
      match_document_chunks: {
        Args: {
          filter_application?: string;
          match_count?: number;
          match_user_id: string;
          query_embedding: string;
        };
        Returns: {
          content: string;
          document_id: string;
          id: string;
          similarity: number;
          title: string;
        }[];
      };
      match_document_chunks_hybrid: {
        Args: {
          filter_application?: string;
          match_count?: number;
          match_user_id: string;
          query_embedding: string;
          query_text: string;
        };
        Returns: {
          content: string;
          document_id: string;
          id: string;
          keyword_rank: number;
          page_number: number;
          section: string;
          similarity: number;
          source_url: string;
          title: string;
        }[];
      };
      match_memories: {
        Args: {
          filter_application?: string;
          filter_type?: string;
          match_count?: number;
          match_user_id: string;
          query_embedding: string;
        };
        Returns: {
          content: string;
          id: string;
          importance: number;
          memory_type: string;
          similarity: number;
        }[];
      };
    };
    Enums: {
      app_role: "admin" | "user";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const;
