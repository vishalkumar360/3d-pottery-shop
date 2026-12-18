import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import NotFound from "@/pages/NotFound";
import ErrorBoundary from "./components/ErrorBoundary";
import Home from "./pages/Home";

const Bag = lazy(() => import("./pages/Bag"));
const Status = lazy(() => import("./pages/Status"));
const Admin = lazy(() => import("./pages/Admin"));

function Router() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/bag" component={Bag} />
        <Route path="/r/:token" component={Status} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Toaster position="top-center" />
      <Router />
    </ErrorBoundary>
  );
}
