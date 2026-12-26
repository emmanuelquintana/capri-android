package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Test

class ResumePlanTest {
    private val total = 1000L

    @Test fun wholePartIsNotAskedForAgain() =
        assertEquals(ResumePlan.Start.WHOLE, ResumePlan.start(total, total))

    @Test fun halfPartResumes() = assertEquals(ResumePlan.Start.RESUME, ResumePlan.start(400, total))

    @Test fun emptyOrOversizedPartStartsFresh() {
        assertEquals(ResumePlan.Start.FRESH, ResumePlan.start(0, total))
        assertEquals(ResumePlan.Start.FRESH, ResumePlan.start(total + 1, total))
    }

    @Test fun error416OnAWholePartGoesToTheCheck() =
        assertEquals(ResumePlan.Reply.WHOLE, ResumePlan.reply(416, total, total, false))

    @Test fun error416OnAStalePartDropsItOnce() {
        assertEquals(ResumePlan.Reply.DROP, ResumePlan.reply(416, 400, total, false))
        assertEquals(ResumePlan.Reply.FAIL, ResumePlan.reply(416, 400, total, true))
    }

    @Test fun normalAnswersStayTheSame() {
        assertEquals(ResumePlan.Reply.APPEND, ResumePlan.reply(206, 400, total, false))
        assertEquals(ResumePlan.Reply.RESTART, ResumePlan.reply(200, 400, total, false))
        assertEquals(ResumePlan.Reply.FAIL, ResumePlan.reply(503, 400, total, false))
    }
}
