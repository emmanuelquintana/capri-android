package io.github.emmanuelquintana.capri

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.Wearable

/**
 * (1.18, layer 2: «Capri en tu reloj») Is there a watch paired to this phone, and has it the Capri watch app?
 * The watch app declares the capability «capri_watch» (wear/src/main/res/values/wear.xml); a node that reports it has the app.
 *
 * - [status] asks Google Play services. Without them (Huawei and others) every call fails and the answer is NoWatch.
 * - [install] opens the store page for Capri on the watch (RemoteActivityHelper), so the watch's own store installs it.
 *   The store needs the same package and signature as the phone's app, which the release build of :wear takes care of.
 * - The callbacks of the Tasks API run on the main thread, so the page can update its views straight away.
 */
object WatchNodes {
    const val CAPABILITY = "capri_watch"
    const val STORE_URL = "market://details?id=io.github.emmanuelquintana.capri"

    sealed class State {
        /** No watch connected (or no Google Play services). */
        object NoWatch : State()
        /** A watch is connected, but Capri is not on it: [nodeId] is where [install] sends the store page. */
        data class WithoutApp(val nodeId: String, val name: String) : State()
        /** Capri is on the watch. */
        data class Ready(val nodeId: String, val name: String) : State()
    }

    /** A connected node, as the decision needs it (the Data Layer's Node, without Android). */
    data class Node(val id: String, val name: String)

    /**
     * Pure: NoWatch when no node is connected; Ready for the first node that reports the capability;
     * otherwise WithoutApp for the first node. [capable] holds the ids of the nodes that report the capability.
     */
    fun choose(nodes: List<Node>, capable: Set<String>): State {
        val first = nodes.firstOrNull() ?: return State.NoWatch
        val ready = nodes.firstOrNull { it.id in capable }
        return if (ready != null) State.Ready(ready.id, ready.name) else State.WithoutApp(first.id, first.name)
    }

    /** The watch's state, passed to [done]. Never throws: a failed lookup is NoWatch (or a watch without the app, if it was seen). */
    fun status(c: Context, done: (State) -> Unit) {
        runCatching {
            Wearable.getNodeClient(c).connectedNodes
                .addOnSuccessListener { list ->
                    val nodes = list.map { Node(it.id, it.displayName) }
                    runCatching {
                        Wearable.getCapabilityClient(c).getCapability(CAPABILITY, CapabilityClient.FILTER_REACHABLE)
                            .addOnSuccessListener { info -> done(choose(nodes, info.nodes.map { it.id }.toSet())) }
                            .addOnFailureListener { done(choose(nodes, emptySet())) }
                    }.onFailure { done(choose(nodes, emptySet())) }
                }
                .addOnFailureListener { done(State.NoWatch) }
        }.onFailure { done(State.NoWatch) }
    }

    /** Opens the Play Store page for Capri on the watch [nodeId]. [failed] runs (on the main thread) if the watch did not take it. */
    fun install(c: Context, nodeId: String, failed: () -> Unit) {
        val intent = Intent(Intent.ACTION_VIEW)
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .setData(Uri.parse(STORE_URL))
        runCatching {
            val future = RemoteActivityHelper(c).startRemoteActivity(intent, nodeId)
            future.addListener({ runCatching { future.get() }.onFailure { failed() } }, ContextCompat.getMainExecutor(c))
        }.onFailure { failed() }
    }
}
