//! OpenTelemetry traces. Railway provides the OTEL_* variables on a traced service; without them (local runs) nothing
//! is recorded.
use crate::crowd::is_game;
use axum::extract::Request;
use axum::http::HeaderMap;
use axum::middleware::Next;
use axum::response::Response;
use opentelemetry::global::{self, BoxedSpan};
use opentelemetry::propagation::{Extractor, TextMapPropagator};
use opentelemetry::trace::{Span, SpanKind, Tracer};
use opentelemetry::{Context, KeyValue};
use opentelemetry_otlp::{SpanExporter, WithExportConfig};
use opentelemetry_sdk::Resource;
use opentelemetry_sdk::propagation::TraceContextPropagator;
use opentelemetry_sdk::trace::SdkTracerProvider;
use std::env;

/// To call before the async runtime starts: the exporter has its own thread.
pub fn start() -> Option<SdkTracerProvider> {
    env::var_os("OTEL_EXPORTER_OTLP_ENDPOINT")?;
    let mut exporter = SpanExporter::builder().with_http();
    if env::var("OTEL_EXPORTER_OTLP_PROTOCOL").is_ok_and(|p| p == "http/json") {
        exporter = exporter.with_protocol(opentelemetry_otlp::Protocol::HttpJson);
    }
    let exporter = exporter.build().inspect_err(|e| eprintln!("no traces: {e}")).ok()?;
    // The SDK reads OTEL_SERVICE_NAME by itself, but not the version.
    let version = env::var("OTEL_SERVICE_VERSION").unwrap_or_default();
    let resource = Resource::builder().with_attribute(KeyValue::new("service.version", version)).build();
    let provider = SdkTracerProvider::builder().with_batch_exporter(exporter).with_resource(resource).build();
    global::set_tracer_provider(provider.clone());
    Some(provider)
}

struct Headers<'a>(&'a HeaderMap);
impl Extractor for Headers<'_> {
    fn get(&self, key: &str) -> Option<&str> {
        self.0.get(key)?.to_str().ok()
    }
    fn keys(&self) -> Vec<&str> {
        self.0.keys().map(|k| k.as_str()).collect()
    }
}

/// A server span that continues the trace of the request, if it has one.
pub fn span(name: String, headers: &HeaderMap) -> BoxedSpan {
    let tracer = global::tracer("de_supelec");
    let parent = TraceContextPropagator::new().extract_with_context(&Context::new(), &Headers(headers));
    tracer.span_builder(name).with_kind(SpanKind::Server).start_with_context(&tracer, &parent)
}

/// One span for each HTTP request. Nothing for the WebSocket itself: see `connection.rs`.
pub async fn trace(req: Request, next: Next) -> Response {
    if is_game(req.uri().path()) {
        return next.run(req).await;
    }
    let mut span = span(req.method().to_string(), req.headers());
    span.set_attribute(KeyValue::new("http.request.method", req.method().to_string()));
    span.set_attribute(KeyValue::new("url.path", req.uri().path().to_owned()));
    let res = next.run(req).await;
    span.set_attribute(KeyValue::new("http.response.status_code", i64::from(res.status().as_u16())));
    res
}
