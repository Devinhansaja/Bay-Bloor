import { Component } from "react";

/** Shows a message instead of a blank page if something breaks. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ padding: "20vh 24px", textAlign: "center" }}>
        <p>Something went wrong. Please refresh the page.</p>
        <p><a href="mailto:info@bayandbloordesigners.com">info@bayandbloordesigners.com</a></p>
      </div>
    );
  }
}
