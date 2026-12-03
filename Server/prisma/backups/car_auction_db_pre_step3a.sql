--
-- PostgreSQL database dump
--

\restrict iPeAYL3ZRdhG3dIeTtVOONtU4O3itisMbFn2CDCfC3iYrXuGYIclytwyteIM9D2

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: account_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.account_status AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'SUSPENDED'
);


--
-- Name: auction_end_reason; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.auction_end_reason AS ENUM (
    'COMPLETED',
    'MANUAL_END',
    'EMERGENCY',
    'OTHER'
);


--
-- Name: auction_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.auction_status AS ENUM (
    'DRAFT',
    'SCHEDULED',
    'LIVE',
    'ENDED',
    'CANCELLED'
);


--
-- Name: auction_vehicle_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.auction_vehicle_status AS ENUM (
    'WAITING',
    'CURRENT',
    'SOLD',
    'UNSOLD'
);


--
-- Name: deposit_payment_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.deposit_payment_status AS ENUM (
    'PENDING',
    'PAID',
    'FAILED'
);


--
-- Name: member_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_role AS ENUM (
    'OWNER',
    'MANAGER',
    'SUB_MANAGER',
    'ACCOUNT_STAFF',
    'PRICING_STAFF',
    'OTHER_STAFF'
);


--
-- Name: member_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_status AS ENUM (
    'ACTIVE',
    'INACTIVE'
);


--
-- Name: notification_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notification_status AS ENUM (
    'PENDING',
    'SENT',
    'FAILED'
);


--
-- Name: notification_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.notification_type AS ENUM (
    'WATCHLIST_UPCOMING',
    'AUCTION_ENDED_EARLY',
    'DEPOSIT_CONFIRMATION'
);


--
-- Name: purchase_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.purchase_status AS ENUM (
    'PENDING',
    'COMPLETED',
    'FORFEITED',
    'CANCELLED'
);


--
-- Name: refund_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.refund_status AS ENUM (
    'NOT_REQUIRED',
    'PENDING',
    'PROCESSING',
    'REFUNDED',
    'FORFEITED'
);


--
-- Name: showroom_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.showroom_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'SUSPENDED'
);


--
-- Name: transaction_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.transaction_status AS ENUM (
    'PENDING',
    'SUCCESS',
    'FAILED'
);


--
-- Name: transaction_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.transaction_type AS ENUM (
    'DEPOSIT',
    'REFUND'
);


--
-- Name: user_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_type AS ENUM (
    'BUYER',
    'STAFF',
    'PLATFORM_ADMIN'
);


--
-- Name: vehicle_condition; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.vehicle_condition AS ENUM (
    'EXCELLENT',
    'GOOD',
    'FAIR',
    'POOR'
);


--
-- Name: vehicle_image_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.vehicle_image_type AS ENUM (
    'FRONT',
    'ENGINE',
    'BACK',
    'SIDE',
    'PAPERWORK_DETAILS'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_logs (
    id bigint NOT NULL,
    showroom_id bigint,
    actor_user_id bigint,
    action character varying(150) NOT NULL,
    entity_type character varying(100),
    entity_id bigint,
    details jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: activity_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.activity_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: activity_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.activity_logs_id_seq OWNED BY public.activity_logs.id;


--
-- Name: auction_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auction_staff (
    id bigint NOT NULL,
    auction_id bigint NOT NULL,
    showroom_member_id bigint NOT NULL,
    assigned_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: auction_staff_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auction_staff_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auction_staff_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auction_staff_id_seq OWNED BY public.auction_staff.id;


--
-- Name: auction_vehicles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auction_vehicles (
    id bigint NOT NULL,
    auction_id bigint NOT NULL,
    vehicle_id bigint NOT NULL,
    lot_number integer NOT NULL,
    starting_price numeric(12,2) NOT NULL,
    current_price numeric(12,2) NOT NULL,
    minimum_increment numeric(12,2) DEFAULT 100 NOT NULL,
    status public.auction_vehicle_status DEFAULT 'WAITING'::public.auction_vehicle_status NOT NULL,
    offer_count integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT auction_vehicles_current_price_check CHECK ((current_price >= (0)::numeric)),
    CONSTRAINT auction_vehicles_minimum_increment_check CHECK ((minimum_increment > (0)::numeric)),
    CONSTRAINT auction_vehicles_starting_price_check CHECK ((starting_price >= (0)::numeric))
);


--
-- Name: auction_vehicles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auction_vehicles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auction_vehicles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auction_vehicles_id_seq OWNED BY public.auction_vehicles.id;


--
-- Name: auctions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auctions (
    id bigint NOT NULL,
    showroom_id bigint NOT NULL,
    auction_name character varying(200) NOT NULL,
    scheduled_start timestamp without time zone NOT NULL,
    started_at timestamp without time zone,
    ended_at timestamp without time zone,
    end_reason public.auction_end_reason,
    end_reason_details text,
    deposit_amount numeric(12,2) DEFAULT 0 NOT NULL,
    status public.auction_status DEFAULT 'DRAFT'::public.auction_status NOT NULL,
    active_controller_id bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT auctions_deposit_amount_check CHECK ((deposit_amount >= (0)::numeric))
);


--
-- Name: auctions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auctions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auctions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auctions_id_seq OWNED BY public.auctions.id;


--
-- Name: bank_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bank_accounts (
    id bigint NOT NULL,
    user_id bigint,
    showroom_id bigint,
    account_holder_name character varying(150) NOT NULL,
    bank_name character varying(150),
    account_number_encrypted text NOT NULL,
    ifsc_code character varying(20),
    upi_id character varying(150),
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT bank_account_owner_check CHECK ((((user_id IS NOT NULL) AND (showroom_id IS NULL)) OR ((user_id IS NULL) AND (showroom_id IS NOT NULL))))
);


--
-- Name: bank_accounts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bank_accounts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bank_accounts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bank_accounts_id_seq OWNED BY public.bank_accounts.id;


--
-- Name: bids; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bids (
    id bigint NOT NULL,
    auction_vehicle_id bigint NOT NULL,
    bidder_user_id bigint NOT NULL,
    bid_number integer NOT NULL,
    offer_number integer NOT NULL,
    amount numeric(12,2) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT bids_amount_check CHECK ((amount > (0)::numeric))
);


--
-- Name: bids_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bids_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bids_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bids_id_seq OWNED BY public.bids.id;


--
-- Name: deposits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deposits (
    id bigint NOT NULL,
    auction_id bigint NOT NULL,
    buyer_user_id bigint NOT NULL,
    amount numeric(12,2) NOT NULL,
    payment_status public.deposit_payment_status DEFAULT 'PENDING'::public.deposit_payment_status NOT NULL,
    refund_status public.refund_status DEFAULT 'NOT_REQUIRED'::public.refund_status NOT NULL,
    paid_at timestamp without time zone,
    refunded_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT deposits_amount_check CHECK ((amount >= (0)::numeric))
);


--
-- Name: deposits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.deposits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: deposits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.deposits_id_seq OWNED BY public.deposits.id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    type public.notification_type NOT NULL,
    message text NOT NULL,
    channel character varying(30) DEFAULT 'WHATSAPP'::character varying NOT NULL,
    status public.notification_status DEFAULT 'PENDING'::public.notification_status NOT NULL,
    sent_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: otp_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.otp_codes (
    id bigint NOT NULL,
    user_id bigint,
    phone character varying(20) NOT NULL,
    code_hash text NOT NULL,
    purpose character varying(50) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    used_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: otp_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.otp_codes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: otp_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.otp_codes_id_seq OWNED BY public.otp_codes.id;


--
-- Name: payment_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_transactions (
    id bigint NOT NULL,
    deposit_id bigint NOT NULL,
    transaction_type public.transaction_type NOT NULL,
    amount numeric(12,2) NOT NULL,
    provider character varying(100),
    provider_reference character varying(200),
    status public.transaction_status DEFAULT 'PENDING'::public.transaction_status NOT NULL,
    transaction_time timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT payment_transactions_amount_check CHECK ((amount > (0)::numeric))
);


--
-- Name: payment_transactions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.payment_transactions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: payment_transactions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.payment_transactions_id_seq OWNED BY public.payment_transactions.id;


--
-- Name: price_changes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.price_changes (
    id bigint NOT NULL,
    auction_vehicle_id bigint NOT NULL,
    changed_by_member_id bigint NOT NULL,
    old_price numeric(12,2) NOT NULL,
    new_price numeric(12,2) NOT NULL,
    offer_number integer NOT NULL,
    reason text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: price_changes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.price_changes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: price_changes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.price_changes_id_seq OWNED BY public.price_changes.id;


--
-- Name: sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales (
    id bigint NOT NULL,
    auction_vehicle_id bigint NOT NULL,
    winning_bid_id bigint NOT NULL,
    buyer_user_id bigint NOT NULL,
    final_amount numeric(12,2) NOT NULL,
    purchase_status public.purchase_status DEFAULT 'PENDING'::public.purchase_status NOT NULL,
    won_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    purchase_completed_at timestamp without time zone,
    CONSTRAINT sales_final_amount_check CHECK ((final_amount > (0)::numeric))
);


--
-- Name: sales_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_id_seq OWNED BY public.sales.id;


--
-- Name: showroom_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.showroom_documents (
    id bigint NOT NULL,
    showroom_id bigint NOT NULL,
    document_type character varying(100) NOT NULL,
    document_url text NOT NULL,
    uploaded_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    verified_at timestamp without time zone
);


--
-- Name: showroom_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.showroom_documents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: showroom_documents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.showroom_documents_id_seq OWNED BY public.showroom_documents.id;


--
-- Name: showroom_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.showroom_members (
    id bigint NOT NULL,
    showroom_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role public.member_role NOT NULL,
    status public.member_status DEFAULT 'ACTIVE'::public.member_status NOT NULL,
    joined_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deactivated_at timestamp without time zone
);


--
-- Name: showroom_members_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.showroom_members_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: showroom_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.showroom_members_id_seq OWNED BY public.showroom_members.id;


--
-- Name: showrooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.showrooms (
    id bigint NOT NULL,
    showroom_name character varying(200) NOT NULL,
    owner_user_id bigint NOT NULL,
    phone character varying(20) NOT NULL,
    email character varying(150),
    address text,
    city character varying(100),
    state character varying(100),
    status public.showroom_status DEFAULT 'PENDING'::public.showroom_status NOT NULL,
    approved_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: showrooms_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.showrooms_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: showrooms_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.showrooms_id_seq OWNED BY public.showrooms.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    full_name character varying(150) NOT NULL,
    phone character varying(20) NOT NULL,
    email character varying(150),
    address text,
    user_type public.user_type DEFAULT 'BUYER'::public.user_type NOT NULL,
    status public.account_status DEFAULT 'ACTIVE'::public.account_status NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: vehicle_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicle_images (
    id bigint NOT NULL,
    vehicle_id bigint NOT NULL,
    image_type public.vehicle_image_type NOT NULL,
    image_url text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vehicle_images_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vehicle_images_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vehicle_images_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vehicle_images_id_seq OWNED BY public.vehicle_images.id;


--
-- Name: vehicles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehicles (
    id bigint NOT NULL,
    showroom_id bigint NOT NULL,
    registration_number character varying(50) NOT NULL,
    make character varying(100) NOT NULL,
    model character varying(100) NOT NULL,
    manufacturing_year integer,
    colour character varying(60),
    owner_number integer,
    condition public.vehicle_condition,
    description text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vehicles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vehicles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vehicles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vehicles_id_seq OWNED BY public.vehicles.id;


--
-- Name: watchlists; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.watchlists (
    id bigint NOT NULL,
    buyer_user_id bigint NOT NULL,
    auction_vehicle_id bigint NOT NULL,
    notify_me boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: watchlists_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.watchlists_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: watchlists_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.watchlists_id_seq OWNED BY public.watchlists.id;


--
-- Name: activity_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs ALTER COLUMN id SET DEFAULT nextval('public.activity_logs_id_seq'::regclass);


--
-- Name: auction_staff id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_staff ALTER COLUMN id SET DEFAULT nextval('public.auction_staff_id_seq'::regclass);


--
-- Name: auction_vehicles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles ALTER COLUMN id SET DEFAULT nextval('public.auction_vehicles_id_seq'::regclass);


--
-- Name: auctions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auctions ALTER COLUMN id SET DEFAULT nextval('public.auctions_id_seq'::regclass);


--
-- Name: bank_accounts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_accounts ALTER COLUMN id SET DEFAULT nextval('public.bank_accounts_id_seq'::regclass);


--
-- Name: bids id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids ALTER COLUMN id SET DEFAULT nextval('public.bids_id_seq'::regclass);


--
-- Name: deposits id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deposits ALTER COLUMN id SET DEFAULT nextval('public.deposits_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: otp_codes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.otp_codes ALTER COLUMN id SET DEFAULT nextval('public.otp_codes_id_seq'::regclass);


--
-- Name: payment_transactions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions ALTER COLUMN id SET DEFAULT nextval('public.payment_transactions_id_seq'::regclass);


--
-- Name: price_changes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_changes ALTER COLUMN id SET DEFAULT nextval('public.price_changes_id_seq'::regclass);


--
-- Name: sales id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales ALTER COLUMN id SET DEFAULT nextval('public.sales_id_seq'::regclass);


--
-- Name: showroom_documents id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_documents ALTER COLUMN id SET DEFAULT nextval('public.showroom_documents_id_seq'::regclass);


--
-- Name: showroom_members id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_members ALTER COLUMN id SET DEFAULT nextval('public.showroom_members_id_seq'::regclass);


--
-- Name: showrooms id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showrooms ALTER COLUMN id SET DEFAULT nextval('public.showrooms_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: vehicle_images id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_images ALTER COLUMN id SET DEFAULT nextval('public.vehicle_images_id_seq'::regclass);


--
-- Name: vehicles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles ALTER COLUMN id SET DEFAULT nextval('public.vehicles_id_seq'::regclass);


--
-- Name: watchlists id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchlists ALTER COLUMN id SET DEFAULT nextval('public.watchlists_id_seq'::regclass);


--
-- Data for Name: activity_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.activity_logs (id, showroom_id, actor_user_id, action, entity_type, entity_id, details, created_at) FROM stdin;
\.


--
-- Data for Name: auction_staff; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auction_staff (id, auction_id, showroom_member_id, assigned_at) FROM stdin;
\.


--
-- Data for Name: auction_vehicles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auction_vehicles (id, auction_id, vehicle_id, lot_number, starting_price, current_price, minimum_increment, status, offer_count, created_at) FROM stdin;
\.


--
-- Data for Name: auctions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auctions (id, showroom_id, auction_name, scheduled_start, started_at, ended_at, end_reason, end_reason_details, deposit_amount, status, active_controller_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: bank_accounts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bank_accounts (id, user_id, showroom_id, account_holder_name, bank_name, account_number_encrypted, ifsc_code, upi_id, is_default, created_at) FROM stdin;
\.


--
-- Data for Name: bids; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.bids (id, auction_vehicle_id, bidder_user_id, bid_number, offer_number, amount, created_at) FROM stdin;
\.


--
-- Data for Name: deposits; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.deposits (id, auction_id, buyer_user_id, amount, payment_status, refund_status, paid_at, refunded_at, created_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notifications (id, user_id, type, message, channel, status, sent_at, created_at) FROM stdin;
\.


--
-- Data for Name: otp_codes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.otp_codes (id, user_id, phone, code_hash, purpose, expires_at, attempts, used_at, created_at) FROM stdin;
6	\N	+919876543210	9d3cb74c1eb4ece05d9880705c2e3df8:4830efdc4e0b5db44ebe30edf45bf9ece027b79b2acd7e0beef4d997f3cab5c2	BUYER_REGISTER	2026-12-03 06:55:05.059	0	\N	2026-12-03 06:50:05.059
8	\N	+91986934343	8c354c5076c0064d4742611c90248a96:1d200748d885ecc495b36e5382d792334ecdab55e5fcefadc1cd1fd97c05b03a	BUYER_REGISTER	2026-12-03 06:56:17.756	0	\N	2026-12-03 06:51:17.756
7	\N	+919869343437	b855cee18864036d679bd60046fe979c:212b7976da129b743015f07349cb4d782fb5f1b8ebbfed0fc212c4c005a1098b	BUYER_REGISTER	2026-12-03 06:56:08.089	0	2026-12-03 06:58:17.535	2026-12-03 06:51:08.089
13	\N	+919869343437	6d08ff30728e499ff819a5e05faec487:1b35fe9c5b9cfc4a3a77aa975546237079502cf0367fac6637476226907a01a1	BUYER_REGISTER	2026-12-03 07:03:17.535	0	\N	2026-12-03 06:58:17.535
\.


--
-- Data for Name: payment_transactions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payment_transactions (id, deposit_id, transaction_type, amount, provider, provider_reference, status, transaction_time, created_at) FROM stdin;
\.


--
-- Data for Name: price_changes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.price_changes (id, auction_vehicle_id, changed_by_member_id, old_price, new_price, offer_number, reason, created_at) FROM stdin;
\.


--
-- Data for Name: sales; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sales (id, auction_vehicle_id, winning_bid_id, buyer_user_id, final_amount, purchase_status, won_at, purchase_completed_at) FROM stdin;
\.


--
-- Data for Name: showroom_documents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.showroom_documents (id, showroom_id, document_type, document_url, uploaded_at, verified, verified_at) FROM stdin;
\.


--
-- Data for Name: showroom_members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.showroom_members (id, showroom_id, user_id, role, status, joined_at, deactivated_at) FROM stdin;
\.


--
-- Data for Name: showrooms; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.showrooms (id, showroom_name, owner_user_id, phone, email, address, city, state, status, approved_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, full_name, phone, email, address, user_type, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: vehicle_images; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vehicle_images (id, vehicle_id, image_type, image_url, created_at) FROM stdin;
\.


--
-- Data for Name: vehicles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.vehicles (id, showroom_id, registration_number, make, model, manufacturing_year, colour, owner_number, condition, description, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: watchlists; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.watchlists (id, buyer_user_id, auction_vehicle_id, notify_me, created_at) FROM stdin;
\.


--
-- Name: activity_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.activity_logs_id_seq', 1, false);


--
-- Name: auction_staff_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auction_staff_id_seq', 1, false);


--
-- Name: auction_vehicles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auction_vehicles_id_seq', 1, false);


--
-- Name: auctions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auctions_id_seq', 1, false);


--
-- Name: bank_accounts_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bank_accounts_id_seq', 1, false);


--
-- Name: bids_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.bids_id_seq', 1, false);


--
-- Name: deposits_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.deposits_id_seq', 1, false);


--
-- Name: notifications_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.notifications_id_seq', 1, false);


--
-- Name: otp_codes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.otp_codes_id_seq', 13, true);


--
-- Name: payment_transactions_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.payment_transactions_id_seq', 1, false);


--
-- Name: price_changes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.price_changes_id_seq', 1, false);


--
-- Name: sales_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.sales_id_seq', 1, false);


--
-- Name: showroom_documents_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.showroom_documents_id_seq', 1, false);


--
-- Name: showroom_members_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.showroom_members_id_seq', 1, true);


--
-- Name: showrooms_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.showrooms_id_seq', 1, true);


--
-- Name: users_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_id_seq', 6, true);


--
-- Name: vehicle_images_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.vehicle_images_id_seq', 1, false);


--
-- Name: vehicles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.vehicles_id_seq', 1, false);


--
-- Name: watchlists_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.watchlists_id_seq', 1, false);


--
-- Name: activity_logs activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);


--
-- Name: auction_staff auction_staff_auction_id_showroom_member_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_staff
    ADD CONSTRAINT auction_staff_auction_id_showroom_member_id_key UNIQUE (auction_id, showroom_member_id);


--
-- Name: auction_staff auction_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_staff
    ADD CONSTRAINT auction_staff_pkey PRIMARY KEY (id);


--
-- Name: auction_vehicles auction_vehicles_auction_id_lot_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles
    ADD CONSTRAINT auction_vehicles_auction_id_lot_number_key UNIQUE (auction_id, lot_number);


--
-- Name: auction_vehicles auction_vehicles_auction_id_vehicle_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles
    ADD CONSTRAINT auction_vehicles_auction_id_vehicle_id_key UNIQUE (auction_id, vehicle_id);


--
-- Name: auction_vehicles auction_vehicles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles
    ADD CONSTRAINT auction_vehicles_pkey PRIMARY KEY (id);


--
-- Name: auctions auctions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auctions
    ADD CONSTRAINT auctions_pkey PRIMARY KEY (id);


--
-- Name: bank_accounts bank_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_pkey PRIMARY KEY (id);


--
-- Name: bids bids_auction_vehicle_id_bid_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_auction_vehicle_id_bid_number_key UNIQUE (auction_vehicle_id, bid_number);


--
-- Name: bids bids_id_auction_vehicle_id_bidder_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_id_auction_vehicle_id_bidder_user_id_key UNIQUE (id, auction_vehicle_id, bidder_user_id);


--
-- Name: bids bids_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_pkey PRIMARY KEY (id);


--
-- Name: deposits deposits_auction_id_buyer_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deposits
    ADD CONSTRAINT deposits_auction_id_buyer_user_id_key UNIQUE (auction_id, buyer_user_id);


--
-- Name: deposits deposits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deposits
    ADD CONSTRAINT deposits_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: otp_codes otp_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.otp_codes
    ADD CONSTRAINT otp_codes_pkey PRIMARY KEY (id);


--
-- Name: payment_transactions payment_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_pkey PRIMARY KEY (id);


--
-- Name: payment_transactions payment_transactions_provider_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_provider_reference_key UNIQUE (provider_reference);


--
-- Name: price_changes price_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_changes
    ADD CONSTRAINT price_changes_pkey PRIMARY KEY (id);


--
-- Name: sales sales_auction_vehicle_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_auction_vehicle_id_key UNIQUE (auction_vehicle_id);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);


--
-- Name: sales sales_winning_bid_relation_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_winning_bid_relation_unique UNIQUE (winning_bid_id, auction_vehicle_id, buyer_user_id);


--
-- Name: showroom_documents showroom_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_documents
    ADD CONSTRAINT showroom_documents_pkey PRIMARY KEY (id);


--
-- Name: showroom_members showroom_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_members
    ADD CONSTRAINT showroom_members_pkey PRIMARY KEY (id);


--
-- Name: showroom_members showroom_members_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_members
    ADD CONSTRAINT showroom_members_user_id_key UNIQUE (user_id);


--
-- Name: showrooms showrooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showrooms
    ADD CONSTRAINT showrooms_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_phone_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_phone_key UNIQUE (phone);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vehicle_images vehicle_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_images
    ADD CONSTRAINT vehicle_images_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);


--
-- Name: vehicles vehicles_showroom_id_registration_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_showroom_id_registration_number_key UNIQUE (showroom_id, registration_number);


--
-- Name: watchlists watchlists_buyer_user_id_auction_vehicle_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchlists
    ADD CONSTRAINT watchlists_buyer_user_id_auction_vehicle_id_key UNIQUE (buyer_user_id, auction_vehicle_id);


--
-- Name: watchlists watchlists_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchlists
    ADD CONSTRAINT watchlists_pkey PRIMARY KEY (id);


--
-- Name: idx_auction_vehicles_auction; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auction_vehicles_auction ON public.auction_vehicles USING btree (auction_id);


--
-- Name: idx_auctions_showroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_auctions_showroom ON public.auctions USING btree (showroom_id);


--
-- Name: idx_bids_auction_vehicle; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bids_auction_vehicle ON public.bids USING btree (auction_vehicle_id, bid_number DESC);


--
-- Name: idx_deposits_buyer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_deposits_buyer ON public.deposits USING btree (buyer_user_id);


--
-- Name: idx_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id);


--
-- Name: idx_sales_buyer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_sales_buyer ON public.sales USING btree (buyer_user_id);


--
-- Name: idx_vehicles_showroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_vehicles_showroom ON public.vehicles USING btree (showroom_id);


--
-- Name: one_live_auction_per_showroom; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX one_live_auction_per_showroom ON public.auctions USING btree (showroom_id) WHERE (status = 'LIVE'::public.auction_status);


--
-- Name: unique_default_showroom_bank; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX unique_default_showroom_bank ON public.bank_accounts USING btree (showroom_id) WHERE ((showroom_id IS NOT NULL) AND (is_default = true));


--
-- Name: unique_default_user_bank; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX unique_default_user_bank ON public.bank_accounts USING btree (user_id) WHERE ((user_id IS NOT NULL) AND (is_default = true));


--
-- Name: activity_logs activity_logs_actor_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES public.users(id);


--
-- Name: activity_logs activity_logs_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: auction_staff auction_staff_auction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_staff
    ADD CONSTRAINT auction_staff_auction_id_fkey FOREIGN KEY (auction_id) REFERENCES public.auctions(id);


--
-- Name: auction_staff auction_staff_showroom_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_staff
    ADD CONSTRAINT auction_staff_showroom_member_id_fkey FOREIGN KEY (showroom_member_id) REFERENCES public.showroom_members(id);


--
-- Name: auction_vehicles auction_vehicles_auction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles
    ADD CONSTRAINT auction_vehicles_auction_id_fkey FOREIGN KEY (auction_id) REFERENCES public.auctions(id);


--
-- Name: auction_vehicles auction_vehicles_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auction_vehicles
    ADD CONSTRAINT auction_vehicles_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);


--
-- Name: auctions auctions_active_controller_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auctions
    ADD CONSTRAINT auctions_active_controller_id_fkey FOREIGN KEY (active_controller_id) REFERENCES public.showroom_members(id);


--
-- Name: auctions auctions_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auctions
    ADD CONSTRAINT auctions_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: bank_accounts bank_accounts_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: bank_accounts bank_accounts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bank_accounts
    ADD CONSTRAINT bank_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: bids bids_auction_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_auction_vehicle_id_fkey FOREIGN KEY (auction_vehicle_id) REFERENCES public.auction_vehicles(id);


--
-- Name: bids bids_bidder_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bids
    ADD CONSTRAINT bids_bidder_user_id_fkey FOREIGN KEY (bidder_user_id) REFERENCES public.users(id);


--
-- Name: deposits deposits_auction_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deposits
    ADD CONSTRAINT deposits_auction_id_fkey FOREIGN KEY (auction_id) REFERENCES public.auctions(id);


--
-- Name: deposits deposits_buyer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deposits
    ADD CONSTRAINT deposits_buyer_user_id_fkey FOREIGN KEY (buyer_user_id) REFERENCES public.users(id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: otp_codes otp_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.otp_codes
    ADD CONSTRAINT otp_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: payment_transactions payment_transactions_deposit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_transactions
    ADD CONSTRAINT payment_transactions_deposit_id_fkey FOREIGN KEY (deposit_id) REFERENCES public.deposits(id);


--
-- Name: price_changes price_changes_auction_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_changes
    ADD CONSTRAINT price_changes_auction_vehicle_id_fkey FOREIGN KEY (auction_vehicle_id) REFERENCES public.auction_vehicles(id);


--
-- Name: price_changes price_changes_changed_by_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.price_changes
    ADD CONSTRAINT price_changes_changed_by_member_id_fkey FOREIGN KEY (changed_by_member_id) REFERENCES public.showroom_members(id);


--
-- Name: sales sale_winning_bid_matches_buyer_and_vehicle; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sale_winning_bid_matches_buyer_and_vehicle FOREIGN KEY (winning_bid_id, auction_vehicle_id, buyer_user_id) REFERENCES public.bids(id, auction_vehicle_id, bidder_user_id);


--
-- Name: sales sales_auction_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_auction_vehicle_id_fkey FOREIGN KEY (auction_vehicle_id) REFERENCES public.auction_vehicles(id);


--
-- Name: sales sales_buyer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_buyer_user_id_fkey FOREIGN KEY (buyer_user_id) REFERENCES public.users(id);


--
-- Name: showroom_documents showroom_documents_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_documents
    ADD CONSTRAINT showroom_documents_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: showroom_members showroom_members_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_members
    ADD CONSTRAINT showroom_members_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: showroom_members showroom_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showroom_members
    ADD CONSTRAINT showroom_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: showrooms showrooms_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.showrooms
    ADD CONSTRAINT showrooms_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.users(id);


--
-- Name: vehicle_images vehicle_images_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicle_images
    ADD CONSTRAINT vehicle_images_vehicle_id_fkey FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);


--
-- Name: vehicles vehicles_showroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_showroom_id_fkey FOREIGN KEY (showroom_id) REFERENCES public.showrooms(id);


--
-- Name: watchlists watchlists_auction_vehicle_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchlists
    ADD CONSTRAINT watchlists_auction_vehicle_id_fkey FOREIGN KEY (auction_vehicle_id) REFERENCES public.auction_vehicles(id);


--
-- Name: watchlists watchlists_buyer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.watchlists
    ADD CONSTRAINT watchlists_buyer_user_id_fkey FOREIGN KEY (buyer_user_id) REFERENCES public.users(id);


--
-- PostgreSQL database dump complete
--

\unrestrict iPeAYL3ZRdhG3dIeTtVOONtU4O3itisMbFn2CDCfC3iYrXuGYIclytwyteIM9D2

